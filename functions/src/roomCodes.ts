import { getDatabase } from "firebase-admin/database";
import * as functions from "firebase-functions/v1";
import { randomInt } from "node:crypto";

import { gameHttps } from "./limits";
import { PARTY_CONFIG } from "./party";
import { VERSUS_CONFIG } from "./versus";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const CODE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_RESERVATION_ATTEMPTS = 12;
const LOOKUP_WINDOW_MS = 60_000;
const MAX_LOOKUPS_PER_WINDOW = 12;

interface Reservation {
  code: string;
  gameId: string;
  expiresAt: number;
}

export async function reserveRoomCode(gameId: string): Promise<Reservation> {
  for (let i = 0; i < MAX_RESERVATION_ATTEMPTS; i++) {
    const code = Array.from({ length: CODE_LENGTH }, () =>
      ALPHABET.charAt(randomInt(ALPHABET.length)),
    ).join("");
    const now = Date.now();
    const expiresAt = now + CODE_TTL_MS;
    const result = await getDatabase()
      .ref(`roomCodes/${code}`)
      .transaction((current) => {
        if (current && current.expiresAt > now) return;
        return { gameId, expiresAt };
      });
    if (result.committed) return { code, gameId, expiresAt };
  }
  throw new functions.https.HttpsError(
    "resource-exhausted",
    "Could not assign a room code. Please try again.",
  );
}

export async function releaseRoomCode(reservation: Reservation) {
  await getDatabase()
    .ref(`roomCodes/${reservation.code}`)
    .transaction((current) =>
      current?.gameId === reservation.gameId &&
      current?.expiresAt === reservation.expiresAt
        ? null
        : undefined,
    );
}

export const resolveRoomCode = gameHttps.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      "unauthenticated",
      "Sign in to join a room.",
    );
  }
  const uid = context.auth.uid;
  const db = getDatabase();
  const now = Date.now();
  const banned = (await db.ref(`users/${uid}/banned`).get()).val();
  if (typeof banned === "number" && banned > now) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "You cannot join rooms.",
    );
  }

  // The lookup index cannot be read by clients, so all guesses pass through
  // this per-account limit, including malformed codes.
  const limit = await db
    .ref(`roomCodeAttempts/${uid}`)
    .transaction((current) => {
      if (!current || current.expiresAt <= now) {
        return { count: 1, expiresAt: now + LOOKUP_WINDOW_MS };
      }
      if (current.count >= MAX_LOOKUPS_PER_WINDOW) return;
      return { ...current, count: current.count + 1 };
    });
  if (!limit.committed) {
    throw new functions.https.HttpsError(
      "resource-exhausted",
      "Too many attempts. Try again in a minute.",
    );
  }

  const code =
    typeof data?.code === "string" && data.code.length <= 32
      ? data.code.trim().toUpperCase()
      : "";
  if (!new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`).test(code)) {
    throw new functions.https.HttpsError(
      "invalid-argument",
      "Enter a six-character room code.",
    );
  }
  const reservation = (await db.ref(`roomCodes/${code}`).get()).val();
  if (!reservation || reservation.expiresAt <= now) {
    throw new functions.https.HttpsError(
      "not-found",
      "Room code not found or expired.",
    );
  }
  const game = (await db.ref(`games/${reservation.gameId}`).get()).val();
  if (
    !game ||
    game.roomCode !== code ||
    game.roomCodeExpiresAt !== reservation.expiresAt
  ) {
    throw new functions.https.HttpsError(
      "not-found",
      "Room code not found or expired.",
    );
  }
  if (game.status !== "waiting" || game.partyStarting || game.versusStarting) {
    throw new functions.https.HttpsError(
      "failed-precondition",
      "This game has already started.",
    );
  }

  const maxPlayers =
    game.mode === "party"
      ? PARTY_CONFIG.maxPlayers
      : game.mode === "versus"
        ? VERSUS_CONFIG.maxPlayers
        : Infinity;
  if (
    !game.users?.[uid] &&
    Object.keys(game.users ?? {}).length >= maxPlayers
  ) {
    throw new functions.https.HttpsError(
      "resource-exhausted",
      "This room is full.",
    );
  }
  // The existing waiting-room join path still enforces membership and status.
  return { gameId: reservation.gameId };
});

/** Bound each cleanup batch and recheck expiry in case a code was reallocated. */
export async function pruneRoomCodes(now = Date.now()) {
  const db = getDatabase();
  for (const path of [
    "roomCodes",
    "roomCodeAttempts",
    "gameCreationAttempts",
  ]) {
    const expired = await db
      .ref(path)
      .orderByChild("expiresAt")
      .endAt(now)
      .limitToFirst(100)
      .get();
    const removals: Promise<unknown>[] = [];
    expired.forEach((entry) => {
      removals.push(
        entry.ref.transaction((current) =>
          current && current.expiresAt <= now ? null : undefined,
        ),
      );
    });
    await Promise.all(removals);
  }
}
