import { getDatabase } from "firebase-admin/database";
import * as functions from "firebase-functions/v1";

import { nextRoomQuota } from "./roomQuota";

// Bound the number of instances per callable, not the total bill.
export const gameHttps = functions.runWith({ maxInstances: 20 }).https;

export async function assertActiveAccount(uid: string) {
  const banned = (await getDatabase().ref(`users/${uid}/banned`).get()).val();
  if (typeof banned === "number" && banned > Date.now()) {
    throw new functions.https.HttpsError(
      "permission-denied",
      "This account is suspended.",
    );
  }
}

/** Every creation attempt uses an atomic, server-owned per-account quota. */
export async function consumeRoomCreation(
  uid: string,
  access: "public" | "private",
) {
  const now = Date.now();
  const result = await getDatabase()
    .ref(`gameCreationAttempts/${uid}`)
    .transaction((current) => nextRoomQuota(current, access, now));
  if (!result.committed) {
    throw new functions.https.HttpsError(
      "resource-exhausted",
      "Too many rooms created recently. Try again later or join a friend's room.",
    );
  }
}
