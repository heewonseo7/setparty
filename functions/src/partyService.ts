import { getDatabase } from "firebase-admin/database";
import * as functions from "firebase-functions/v1";

import { assertActiveAccount, gameHttps } from "./limits";
import {
  PARTY_CONFIG,
  difficultyFeatures,
  makeBoard,
  resolveRound,
  roundConfig,
  scorePlayer,
} from "./party";
import type {
  PartyAttempts,
  PartyPlayer,
  PartyRoundResolution,
  PartySpeed,
} from "./party";

type Phase = "live" | "reveal" | "done";

interface PartyState {
  phase: Phase;
  round: number;
  speed: PartySpeed;
  board: string[];
  startsAt: number;
  endsAt: number;
  acceptUntil: number;
  players: Record<string, PartyPlayer>;
  resolvedAt?: number;
  lastResult?: PartyRoundResolution["lastResult"] & { voided: boolean };
  winner?: string;
}

interface Room {
  host: string;
  mode: string;
  status: string;
  users?: Record<string, number>;
  partySpeed?: PartySpeed;
  partyStarting?: boolean;
}

function requireGameId(data: unknown): string {
  const gameId = (data as { gameId?: unknown } | null)?.gameId;
  if (
    typeof gameId !== "string" ||
    gameId.length > 64 ||
    !/^[a-zA-Z0-9_-]+$/.test(gameId)
  ) {
    throw new functions.https.HttpsError("invalid-argument", "Invalid gameId.");
  }
  return gameId;
}

function requireUser(context: functions.https.CallableContext): string {
  if (!context.auth)
    throw new functions.https.HttpsError("unauthenticated", "Sign in first.");
  return context.auth.uid;
}

function checkWaitingRoom(room: Room | null, uid: string) {
  if (!room)
    throw new functions.https.HttpsError("not-found", "Room not found.");
  if (room.host !== uid)
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the host can start.",
    );
  if (room.mode !== "party" || room.status !== "waiting")
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Not a waiting party room.",
    );

  const players = Object.keys(room.users ?? {});
  if (
    !players.includes(uid) ||
    players.length < PARTY_CONFIG.minPlayers ||
    players.length > PARTY_CONFIG.maxPlayers
  )
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Party mode requires 2 to 8 players, including the host.",
    );
}

function liveRound(
  round: number,
  speed: PartySpeed,
  players: Record<string, PartyPlayer>,
  board: string[],
): PartyState {
  const startsAt = Date.now() + PARTY_CONFIG.roundLeadMs;
  const endsAt = startsAt + roundConfig(round, speed).durationMs;
  return {
    phase: "live",
    round,
    speed,
    players,
    board,
    startsAt,
    endsAt,
    acceptUntil: endsAt + PARTY_CONFIG.graceMs,
  };
}

/** Freeze room membership and settings before publishing the first board. */
export const startParty = gameHttps.onCall(async (data, context) => {
  const uid = requireUser(context);
  await assertActiveAccount(uid);
  const gameId = requireGameId(data);
  const db = getDatabase();
  const roomRef = db.ref(`games/${gameId}`);
  const partyRef = db.ref(`parties/${gameId}`);
  checkWaitingRoom((await roomRef.get()).val(), uid);

  // This lock is server-owned. The database rules freeze lobby settings and
  // membership while it exists. A host can retry a partially completed start.
  const locked = await roomRef.transaction((room: Room | null) => {
    if (!room) return room;
    if (room.host !== uid || room.mode !== "party" || room.status !== "waiting")
      return;
    const players = Object.keys(room.users ?? {});
    if (
      !players.includes(uid) ||
      players.length < PARTY_CONFIG.minPlayers ||
      players.length > PARTY_CONFIG.maxPlayers
    )
      return;
    return { ...room, partyStarting: true };
  });
  const room = locked.snapshot.val() as Room | null;
  checkWaitingRoom(room, uid);
  if (!locked.committed || !room?.partyStarting)
    throw new functions.https.HttpsError("aborted", "Room changed. Try again.");

  const speed = room.partySpeed ?? "normal";
  const players = Object.fromEntries(
    Object.keys(room.users ?? {}).map((id) => [
      id,
      { lives: PARTY_CONFIG.initialLives },
    ]),
  );
  const board = makeBoard(1, speed, Math.random);

  // The legacy deck is provisioned for waiting rooms so a host can switch
  // modes. It must not become part of an active party game.
  await db.ref(`gameData/${gameId}`).remove();
  const initialized = await partyRef.transaction((party: PartyState | null) => {
    if (party) return;
    return liveRound(1, speed, players, board);
  });
  const party = initialized.snapshot.val() as PartyState | null;
  if (!party)
    throw new functions.https.HttpsError(
      "aborted",
      "Party not initialized. Try again.",
    );

  await roomRef.transaction((current) => {
    if (!current) return current;
    if (current.status !== "waiting" || !current.partyStarting) return;
    return {
      ...current,
      partyStarting: null,
      status: "ingame",
      startedAt: party.startsAt,
    };
  });

  return { round: party.round, phase: party.phase };
});

type RoundAnswers = Record<string, PartyAttempts>;

function matches(state: PartyState | null, round: number, phase: Phase) {
  return state?.round === round && state.phase === phase;
}

function response(state: PartyState, advanced: boolean) {
  return { advanced, round: state.round, phase: state.phase };
}

/**
 * Repairable post-commit side effects. Once a party leaves live, answers are
 * immutable. Persist its log before allowing the next round to replace it.
 */
async function persistResolution(gameId: string, state: PartyState) {
  if (
    state.phase === "live" ||
    !state.lastResult ||
    state.resolvedAt === undefined
  )
    return;

  const db = getDatabase();
  const answers =
    (await db.ref(`partyAnswers/${gameId}/${state.round}`).get()).val() ?? {};
  const log = {
    board: state.board,
    startsAt: state.startsAt,
    endsAt: state.endsAt,
    resolvedAt: state.resolvedAt,
    speed: state.speed,
    answers,
    difficulty: difficultyFeatures(state.board),
    result: {
      ...state.lastResult,
      playersAfter: state.players,
      ...(state.winner ? { winner: state.winner } : {}),
    },
  };
  await db.ref(`partyLogs/${gameId}/${state.round}`).transaction((existing) => {
    if (existing !== null) return;
    return log;
  });

  if (state.phase === "done") {
    await db.ref(`games/${gameId}`).transaction((game) => {
      if (!game) return game;
      if (game.mode !== "party" || game.status !== "ingame") return;
      return { ...game, status: "done", endedAt: state.resolvedAt };
    });
  }
}

/** Clients may request advancement; only the server can decide it is due. */
export const advanceParty = gameHttps.onCall(async (data, context) => {
  const uid = requireUser(context);
  await assertActiveAccount(uid);
  const gameId = requireGameId(data);
  const round = data.round;
  const phase = data.phase;
  if (
    !Number.isSafeInteger(round) ||
    round < 1 ||
    (phase !== "live" && phase !== "reveal")
  )
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Invalid round or phase.",
    );

  const db = getDatabase();
  const partyRef = db.ref(`parties/${gameId}`);
  const state = (await partyRef.get()).val() as PartyState | null;
  if (!state)
    throw new functions.https.HttpsError("not-found", "Party not found.");
  if (!Object.hasOwn(state.players, uid))
    throw new functions.https.HttpsError(
      "permission-denied",
      "Not a party player.",
    );

  // A request for an already resolved phase can repair a missed log or room
  // update without changing the party again.
  if (state.phase !== "live") await persistResolution(gameId, state);
  if (!matches(state, round, phase)) return response(state, false);

  if (phase === "reveal") {
    if (Date.now() < state.resolvedAt! + PARTY_CONFIG.revealMs)
      return response(state, false);
    const board = makeBoard(round + 1, state.speed, Math.random);
    const result = await partyRef.transaction((current: PartyState | null) => {
      if (!current) return current;
      if (!matches(current, round, "reveal")) return;
      if (Date.now() < current.resolvedAt! + PARTY_CONFIG.revealMs) return;
      return liveRound(round + 1, current.speed, current.players, board);
    });
    return response(result.snapshot.val() as PartyState, result.committed);
  }

  // Do not score a board while startParty is still publishing the room.
  const roomStatus = (await db.ref(`games/${gameId}/status`).get()).val();
  if (roomStatus !== "ingame") return response(state, false);

  // Take the time BEFORE reading attempts. If the grace period expires during
  // the read, this snapshot may not yet contain the last accepted write.
  const readStartedAt = Date.now();
  const answers: RoundAnswers =
    (await db.ref(`partyAnswers/${gameId}/${round}`).get()).val() ?? {};
  if (readStartedAt <= state.acceptUntil) {
    const allAnswered = Object.entries(state.players)
      .filter(([, player]) => player.lives > 0)
      .every(([id]) => {
        const scored = scorePlayer(
          state.board,
          answers[id] ?? {},
          state.startsAt,
          state.endsAt,
        );
        // Wait out the last answer's millisecond so equal-time attempts cannot
        // arrive after the immutable snapshot and alter the ordering.
        return (
          scored.timeMs !== undefined &&
          state.startsAt + scored.timeMs < readStartedAt
        );
      });
    if (!allAnswered) return response(state, false);
  }

  const resolution = resolveRound({ ...state, answers });
  const result = await partyRef.transaction((current: PartyState | null) => {
    if (!current) return current;
    if (!matches(current, round, "live")) return;
    return {
      ...current,
      phase: resolution.winner ? "done" : "reveal",
      players: resolution.players,
      resolvedAt: Date.now(),
      lastResult: { ...resolution.lastResult, voided: resolution.voided },
      ...(resolution.winner ? { winner: resolution.winner } : {}),
    };
  });

  const next = result.snapshot.val() as PartyState;
  if (next.phase !== "live") await persistResolution(gameId, next);
  return response(next, result.committed);
});
