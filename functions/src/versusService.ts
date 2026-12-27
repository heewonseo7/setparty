import { getDatabase } from "firebase-admin/database";
import * as functions from "firebase-functions/v1";

import { generateDeck } from "./game";
import { assertActiveAccount, gameHttps } from "./limits";
import { VERSUS_CONFIG, applyVersusAction, createVersusState } from "./versus";
import type { VersusAction, VersusOutcome, VersusState } from "./versus";

type Room = {
  host: string;
  mode: string;
  status: string;
  users?: Record<string, number>;
  versusStarting?: boolean;
};

function identity(data: unknown, context: functions.https.CallableContext) {
  if (!context.auth)
    throw new functions.https.HttpsError("unauthenticated", "Sign in first.");
  const gameId = (data as { gameId?: unknown } | null)?.gameId;
  if (
    typeof gameId !== "string" ||
    gameId.length > 64 ||
    !/^[a-zA-Z0-9_-]+$/.test(gameId)
  ) {
    throw new functions.https.HttpsError("invalid-argument", "Invalid gameId.");
  }
  return { gameId, uid: context.auth.uid };
}

function waitingRoom(room: Room | null, uid: string) {
  const users = Object.keys(room?.users ?? {});
  return (
    room?.host === uid &&
    room.mode === "versus" &&
    room.status === "waiting" &&
    users.includes(uid) &&
    users.length >= VERSUS_CONFIG.minPlayers &&
    users.length <= VERSUS_CONFIG.maxPlayers
  );
}

export const startVersus = gameHttps.onCall(async (data, context) => {
  const { gameId, uid } = identity(data, context);
  await assertActiveAccount(uid);
  const db = getDatabase();
  const roomRef = db.ref(`games/${gameId}`);
  const raceRef = db.ref(`versus/${gameId}`);
  const room = (await roomRef.get()).val() as Room | null;
  if (!room)
    throw new functions.https.HttpsError("not-found", "Room not found.");
  if (room.host !== uid)
    throw new functions.https.HttpsError(
      "permission-denied",
      "Only the host can start.",
    );
  if (!waitingRoom(room, uid))
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Versus requires two to eight players in a waiting room.",
    );

  // Freeze the lobby before publishing any private boards. A host can retry
  // if a previous start was interrupted after acquiring the lock.
  const locked = await roomRef.transaction((current: Room | null) => {
    if (!current) return current;
    if (!waitingRoom(current, uid)) return;
    return { ...current, versusStarting: true };
  });
  const frozen = locked.snapshot.val() as Room | null;
  if (!locked.committed || !frozen?.versusStarting)
    throw new functions.https.HttpsError("aborted", "Room changed. Try again.");

  // The pre-generated classic deck is not used by Versus.
  await db.ref(`gameData/${gameId}`).remove();
  const shuffled = generateDeck();
  const result = await raceRef.transaction((existing: VersusState | null) => {
    if (existing) return;
    return createVersusState(
      shuffled,
      Object.keys(frozen.users ?? {}),
      Date.now() + VERSUS_CONFIG.startLeadMs,
    );
  });
  const state = result.snapshot.val() as VersusState | null;
  if (!state)
    throw new functions.https.HttpsError(
      "aborted",
      "Race not initialized. Try again.",
    );

  await roomRef.transaction((current) => {
    if (!current) return current;
    if (
      current.mode !== "versus" ||
      current.status !== "waiting" ||
      !current.versusStarting
    )
      return;
    return {
      ...current,
      versusStarting: null,
      status: "ingame",
      startedAt: state.race.startsAt,
    };
  });
  return { startsAt: state.race.startsAt };
});

async function syncRoom(gameId: string, state: VersusState) {
  if (state.race.phase !== "done") return;
  await getDatabase()
    .ref(`games/${gameId}`)
    .transaction((room) => {
      if (!room) return room;
      if (room.mode !== "versus" || room.status !== "ingame") return;
      return { ...room, status: "done", endedAt: state.race.endedAt };
    });
}

function actionFrom(data: any): VersusAction | "sync" {
  if (data.action === "sync") return "sync";
  if (data.action === "forfeit") return { action: "forfeit" };
  if (
    data.action !== "guess" ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !Array.isArray(data.cards) ||
    data.cards.length !== 3 ||
    !data.cards.every(
      (card: unknown) => typeof card === "string" && /^[0-2]{4}$/.test(card),
    )
  ) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Invalid race action.",
    );
  }
  return { action: "guess", cards: data.cards, revision: data.revision };
}

/** Every guess is validated in a transaction; only summary and own board are readable. */
export const playVersus = gameHttps.onCall(async (data, context) => {
  const { gameId, uid } = identity(data, context);
  await assertActiveAccount(uid);
  const action = actionFrom(data);
  const db = getDatabase();
  const ref = db.ref(`versus/${gameId}`);
  const state = (await ref.get()).val() as VersusState | null;
  if (!state)
    throw new functions.https.HttpsError("not-found", "Race not found.");
  if (!Object.hasOwn(state.race.players, uid))
    throw new functions.https.HttpsError(
      "permission-denied",
      "Not a race player.",
    );

  if (action === "sync" || state.race.phase === "done") {
    await syncRoom(gameId, state);
    return { outcome: "inactive", revision: state.race.players[uid].revision };
  }
  if ((await db.ref(`games/${gameId}/status`).get()).val() !== "ingame")
    throw new functions.https.HttpsError(
      "failed-precondition",
      "Race has not started.",
    );

  let outcome: VersusOutcome = "inactive";
  const committed = await ref.transaction((current: VersusState | null) => {
    if (!current) return current;
    const next = applyVersusAction(current, uid, action, Date.now());
    outcome = next.outcome;
    if (next.state === current) return;
    return next.state;
  });
  const next = committed.snapshot.val() as VersusState | null;
  if (!next)
    throw new functions.https.HttpsError("aborted", "Race changed. Try again.");
  await syncRoom(gameId, next);
  return { outcome, revision: next.race.players[uid].revision };
});
