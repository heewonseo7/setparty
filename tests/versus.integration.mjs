import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  ref,
  serverTimestamp,
  set,
} from "firebase/database";
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable,
} from "firebase/functions";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const projectId = "demo-setparty";
const databaseURL = `https://${projectId}.firebaseio.com`;
const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (!databaseHost || !authHost)
  throw new Error("Run this test with the Firebase emulator suite.");

const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const adminApp = require("firebase-admin/app");
const adminDatabase = require("firebase-admin/database");
const { listSets } = require("../functions/lib/party.js");

const admin = adminApp.initializeApp({ projectId, databaseURL }, "integration");
const db = adminDatabase.getDatabase(admin);
const clients = [];

async function makeClient(index) {
  const app = initializeApp(
    { projectId, apiKey: projectId, databaseURL },
    `player-${index}`,
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${authHost}`, { disableWarnings: true });
  const [host, port] = databaseHost.split(":");
  const database = getDatabase(app);
  connectDatabaseEmulator(database, host, Number(port));
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  return {
    uid: user.uid,
    app,
    database,
    call: async (name, data) =>
      (await httpsCallable(functions, name)(data)).data,
  };
}

before(
  async () => {
    // Keep user creation sequential to avoid overlapping auth connections.
    for (let i = 0; i < 4; i++) clients.push(await makeClient(i));
  },
  { timeout: 40_000 },
);

after(async () => {
  await Promise.all(clients.map(({ app }) => deleteApp(app)));
  await adminApp.deleteApp(admin);
});

async function read(path) {
  return (await db.ref(path).once("value")).val();
}

function clientRef(client, path) {
  return ref(client.database, path);
}

async function createRoom(gameId, players, mode = "versus") {
  await players[0].call("createGame", {
    gameId,
    mode,
    access: "private",
  });
  await Promise.all(
    players.map((player) =>
      set(
        clientRef(player, `games/${gameId}/users/${player.uid}`),
        serverTimestamp(),
      ),
    ),
  );
}

async function waitUntil(timestamp) {
  await sleep(Math.max(0, timestamp - Date.now()) + 35);
}

async function deny(action) {
  await assert.rejects(action, /permission.denied/i);
}

test(
  "versus keeps private boards independent, validates every guess, and records finish order",
  { timeout: 120_000 },
  async () => {
    const [host, guest, third, outsider] = clients;
    const gameId = "versus-race";
    await createRoom(gameId, [host], "versus");
    await assert.rejects(host.call("startVersus", { gameId }), /two to eight/);
    for (const player of [guest, third])
      await set(
        clientRef(player, `games/${gameId}/users/${player.uid}`),
        serverTimestamp(),
      );
    await assert.rejects(
      guest.call("startVersus", { gameId }),
      /Only the host/,
    );
    await deny(set(clientRef(host, `games/${gameId}/status`), "ingame"));
    await host.call("startVersus", { gameId });

    const racePath = `versus/${gameId}/race`;
    const boardPath = (player) => `versus/${gameId}/boards/${player.uid}`;
    const ownBoard = async (player) =>
      (await get(clientRef(player, boardPath(player)))).val();
    const race = await read(racePath);
    const hostBoard = await ownBoard(host);
    const guestBoard = await ownBoard(guest);
    assert.deepEqual(hostBoard, guestBoard);
    assert.equal(race.players[host.uid].remaining, 81);
    assert.equal(await read(`gameData/${gameId}`), null);
    await deny(get(clientRef(host, boardPath(guest))));
    await deny(get(clientRef(host, `versus/${gameId}/private/${host.uid}`)));
    await deny(get(clientRef(host, `versus/${gameId}`)));
    await deny(
      set(clientRef(host, `${racePath}/players/${host.uid}/remaining`), 0),
    );
    await deny(
      set(clientRef(host, boardPath(host)), { cards: ["0000"], revision: 99 }),
    );
    await deny(set(clientRef(host, `games/${gameId}/mode`), "normal"));
    await assert.rejects(
      outsider.call("playVersus", { gameId, action: "forfeit" }),
      /Not a race player/,
    );
    await assert.rejects(host.call("finishGame", { gameId }), /Use playVersus/);
    await waitUntil(race.startsAt);
    const cards = listSets(hostBoard.cards)[0];
    const callGuess = (player, revision, cards) =>
      player.call("playVersus", { gameId, action: "guess", cards, revision });
    const wrong = await callGuess(host, hostBoard.revision, [
      cards[0],
      cards[0],
      cards[1],
    ]);
    assert.equal(wrong.outcome, "wrong");
    assert.equal((await ownBoard(host)).revision, 1);
    assert.equal((await read(racePath)).players[host.uid].remaining, 81);
    const attempts = await Promise.all(
      Array.from({ length: 4 }, () => callGuess(host, 1, cards)),
    );
    assert.equal(
      attempts.filter((attempt) => attempt.outcome === "correct").length,
      1,
    );
    assert.equal((await read(racePath)).players[host.uid].remaining, 78);
    assert.deepEqual(await ownBoard(guest), guestBoard);
    assert.equal(
      (await callGuess(guest, guestBoard.revision, cards)).outcome,
      "correct",
    );
    await third.call("playVersus", { gameId, action: "forfeit" });

    async function solve(player) {
      for (let i = 0; i < 27; i++) {
        const current = await read(racePath);
        if (current.players[player.uid].status !== "racing") return;
        const board = await ownBoard(player);
        const guess = listSets(board.cards)[0];
        assert.ok(guess, "a racing board must contain a set");
        const response = await callGuess(player, board.revision, guess);
        assert.equal(response.outcome, "correct");
      }
      assert.equal(
        (await read(racePath)).players[player.uid].status,
        "finished",
      );
    }

    await solve(host);
    const first = await read(racePath);
    assert.equal(first.winner, host.uid);
    assert.equal(first.players[host.uid].place, 1);
    assert.equal(first.players[guest.uid].status, "racing");
    assert.equal(await read(`games/${gameId}/status`), "ingame");
    await solve(guest);
    const done = await read(racePath);
    assert.equal(done.winner, host.uid);
    assert.equal(done.phase, "done");
    assert.equal(done.players[guest.uid].place, 2);
    assert.equal(done.players[third.uid].status, "forfeited");
    assert.equal(await read(`games/${gameId}/status`), "done");
    assert.equal(await read(`userStats/${host.uid}/versus`), null);
  },
);

test(
  "room codes resolve case-insensitively and reject unusable or unauthorized lookups",
  { timeout: 90_000 },
  async () => {
    const [host, guest, third, outsider] = clients;
    const [room, other] = await Promise.all([
      host.call("createGame", { gameId: "code-room", access: "private" }),
      host.call("createGame", { gameId: "code-other", access: "private" }),
    ]);
    assert.match(room.roomCode, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    assert.notEqual(room.roomCode, other.roomCode);
    assert.ok(room.roomCodeExpiresAt > Date.now());
    assert.deepEqual(
      await guest.call("resolveRoomCode", {
        code: room.roomCode.toLowerCase(),
      }),
      { gameId: "code-room" },
    );
    await deny(get(clientRef(guest, `roomCodes/${room.roomCode}`)));
    await deny(get(clientRef(guest, "roomCodeAttempts")));
    await deny(set(clientRef(guest, `roomCodes/${room.roomCode}`), null));
    await deny(
      set(clientRef(host, "games/code-room/roomCode"), other.roomCode),
    );
    await assert.rejects(
      host.call("createGame", { gameId: "code-room", access: "private" }),
      /already exists/,
    );
    assert.deepEqual(
      await guest.call("resolveRoomCode", { code: room.roomCode }),
      { gameId: "code-room" },
    );

    await db.ref("games/code-room/status").set("ingame");
    await assert.rejects(
      guest.call("resolveRoomCode", { code: room.roomCode }),
      /already started/,
    );
    await db.ref("games/code-other").update({
      mode: "versus",
      users: Object.fromEntries(
        Array.from({ length: 8 }, (_, i) => [`full-player-${i}`, Date.now()]),
      ),
    });
    await assert.rejects(
      guest.call("resolveRoomCode", { code: other.roomCode }),
      /room is full/,
    );
    await db.ref(`roomCodes/${other.roomCode}/expiresAt`).set(Date.now() - 1);
    await assert.rejects(
      guest.call("resolveRoomCode", { code: other.roomCode }),
      /not found or expired/,
    );
    await db.ref(`users/${third.uid}/banned`).set(Date.now() + 60_000);
    await assert.rejects(
      third.call("resolveRoomCode", { code: room.roomCode }),
      /cannot join rooms/,
    );
    for (let i = 0; i < 12; i++) {
      await assert.rejects(
        outsider.call("resolveRoomCode", { code: "bad" }),
        /six-character/,
      );
    }
    await assert.rejects(
      outsider.call("resolveRoomCode", { code: room.roomCode }),
      /Too many attempts/,
    );
  },
);

test("moderation fields and legacy writes are protected", async () => {
  const [host, guest] = clients;
  const guestPath = `users/${guest.uid}`;
  const guestRef = clientRef(guest, guestPath);
  const profile = { name: "Guest", color: "blue" };
  await set(guestRef, profile);
  await deny(set(clientRef(guest, `${guestPath}/admin`), true));
  await deny(set(clientRef(guest, `${guestPath}/banned`), 0));

  // Only trusted server code can grant moderator status.
  await db.ref(`users/${host.uid}`).set({
    name: "Moderator",
    color: "blue",
    admin: true,
  });
  const until = Date.now() + 60_000;
  await set(clientRef(host, `${guestPath}/banned`), until);
  assert.equal(await read(`${guestPath}/banned`), until);
  await deny(set(clientRef(guest, `${guestPath}/banned`), null));
  await deny(set(guestRef, profile));
  await deny(set(guestRef, null));
  await deny(set(clientRef(host, `${guestPath}/admin`), true));
  await assert.rejects(
    guest.call("createGame", { gameId: "blocked-room", access: "private" }),
    /suspended/,
  );
  const message = {
    user: guest.uid,
    message: "Hello",
    time: serverTimestamp(),
  };
  await deny(set(clientRef(guest, "lobbyChat/banned-message"), message));
  await deny(set(clientRef(guest, "chats/code-room/banned-message"), message));
  await set(clientRef(host, `${guestPath}/banned`), null);
  await set(clientRef(guest, "lobbyChat/allowed-message"), {
    ...message,
    time: serverTimestamp(),
  });
  await deny(set(clientRef(guest, "chats/missing-room/message"), message));

  await createRoom("classic-security", [host], "normal");
  const eventRef = clientRef(host, "gameData/classic-security/events/guess");
  const guess = {
    user: host.uid,
    c1: "0000",
    c2: "1111",
    c3: "2222",
    time: serverTimestamp(),
  };
  await deny(set(eventRef, guess));
  await db.ref("games/classic-security/status").set("ingame");
  await deny(set(eventRef, { ...guess, extra: "unexpected" }));
  await set(eventRef, guess);
  await db.ref("games/classic-security/status").set("done");
  await deny(
    set(clientRef(host, "gameData/classic-security/events/late"), guess),
  );

  // UltraSet is the one legacy mode that submits four cards.
  await createRoom("ultra-security", [host], "ultraset");
  await db.ref("games/ultra-security/status").set("ingame");
  const ultraRef = clientRef(host, "gameData/ultra-security/events/guess");
  await deny(set(ultraRef, guess));
  await deny(set(ultraRef, { ...guess, c4: "9999" }));
  await set(ultraRef, { ...guess, c4: "0011" });

  await createRoom("party-security", [host], "party");
  await deny(get(clientRef(host, "gameData/party-security")));
});

test("room creation quota is private, concurrent, and counts both access modes", async () => {
  const [host] = clients;
  const path = `gameCreationAttempts/${host.uid}`;
  const expiresAt = Date.now() + 60_000;
  await db.ref(path).set({ count: 23, publicCount: 0, expiresAt });
  await deny(get(clientRef(host, path)));
  await deny(set(clientRef(host, path), null));
  const results = await Promise.allSettled(
    ["private", "public", "private"].map((access, i) =>
      host.call("createGame", { gameId: `quota-${i}`, access }),
    ),
  );
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  for (const result of results) {
    if (result.status === "rejected") {
      assert.match(result.reason.message, /Too many rooms/);
    }
  }
  assert.equal((await read(path)).count, 24);

  await db.ref(path).set({ count: 8, publicCount: 8, expiresAt });
  await assert.rejects(
    host.call("createGame", { gameId: "quota-public", access: "public" }),
    /Too many rooms/,
  );
  await host.call("createGame", { gameId: "quota-private", access: "private" });
  await db
    .ref(path)
    .child("expiresAt")
    .set(Date.now() - 1);
  await host.call("createGame", { gameId: "quota-reset", access: "public" });
  const reset = await read(path);
  assert.equal(reset.count, 1);
  assert.equal(reset.publicCount, 1);
});
