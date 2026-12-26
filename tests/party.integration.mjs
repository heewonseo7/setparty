import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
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
const { listSets, PARTY_CONFIG } = require("../functions/lib/party.js");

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
    // Keep user creation sequential to avoid opening nine auth connections at once.
    for (let i = 0; i < 9; i++) clients.push(await makeClient(i));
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

async function createRoom(
  gameId,
  players,
  mode = "party",
  partySpeed = "normal",
) {
  await players[0].call("createGame", {
    gameId,
    mode,
    partySpeed,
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

async function start(gameId) {
  await clients[0].call("startParty", { gameId });
  return read(`parties/${gameId}`);
}

async function advance(player, gameId, party) {
  return player.call("advanceParty", {
    gameId,
    round: party.round,
    phase: party.phase,
  });
}

async function waitUntil(timestamp) {
  await sleep(Math.max(0, timestamp - Date.now()) + 35);
}

function answerPath(gameId, round, player) {
  return `partyAnswers/${gameId}/${round}/${player.uid}`;
}

function guess(cards, time = serverTimestamp()) {
  const [c1, c2, c3] = cards;
  return { c1, c2, c3, time };
}

async function submit(player, gameId, party, cards = listSets(party.board)[0]) {
  const attempt = push(
    clientRef(player, answerPath(gameId, party.round, player)),
  );
  await set(attempt, guess(cards));
  return attempt;
}

async function deny(action) {
  await assert.rejects(action, /permission.denied/i);
}

test(
  "only the host can start a valid waiting party; legacy games still start",
  { timeout: 45_000 },
  async () => {
    const [host, guest] = clients;
    const gameId = "lobby";
    await createRoom(gameId, [host]);

    await assert.rejects(host.call("startParty", { gameId }), /2 to 8 players/);
    await set(
      clientRef(guest, `games/${gameId}/users/${guest.uid}`),
      serverTimestamp(),
    );
    await assert.rejects(guest.call("startParty", { gameId }), /Only the host/);
    await deny(set(clientRef(host, `games/${gameId}/status`), "ingame"));
    await deny(
      update(clientRef(host, `games/${gameId}`), {
        mode: "normal",
        status: "ingame",
        startedAt: serverTimestamp(),
      }),
    );
    await deny(set(clientRef(guest, `games/${gameId}/partySpeed`), "chill"));

    await set(clientRef(host, `games/${gameId}/mode`), "normal");
    await assert.rejects(
      host.call("startParty", { gameId }),
      /Not a waiting party room/,
    );
    await set(clientRef(host, `games/${gameId}/mode`), "party");
    await set(clientRef(host, `games/${gameId}/partySpeed`), "chill");
    const party = await start(gameId);
    assert.equal(party.round, 1);
    assert.equal(party.speed, "chill");
    assert.equal(party.endsAt - party.startsAt, 20_000);
    assert.equal(party.acceptUntil - party.endsAt, PARTY_CONFIG.graceMs);
    assert.equal(party.board.length, 12);
    assert.equal(party.players[host.uid].lives, 3);
    assert.equal(await read(`games/${gameId}/status`), "ingame");
    assert.equal(await read(`gameData/${gameId}`), null);
    await deny(set(clientRef(host, `games/${gameId}/mode`), "normal"));
    await deny(set(clientRef(host, `games/${gameId}/partySpeed`), "normal"));
    await assert.rejects(
      host.call("startParty", { gameId }),
      /Not a waiting party room/,
    );
    await assert.rejects(
      host.call("finishGame", { gameId }),
      /Use advanceParty/,
    );

    await createRoom("too-many", clients);
    await assert.rejects(
      host.call("startParty", { gameId: "too-many" }),
      /2 to 8 players/,
    );

    await createRoom("classic", [host], "normal");
    await update(clientRef(host, "games/classic"), {
      status: "ingame",
      startedAt: serverTimestamp(),
    });
    assert.equal(await read("games/classic/status"), "ingame");
    assert.equal((await read("gameData/classic/deck")).length, 81);
    await deny(set(clientRef(host, "games/classic/mode"), "party"));
  },
);

test(
  "answer rules protect timestamps, ownership, rounds, and eliminated players",
  { timeout: 45_000 },
  async () => {
    const [host, guest, eliminated, outsider] = clients;
    const gameId = "security";
    await createRoom(gameId, [host, guest, eliminated]);
    const party = await start(gameId);
    const cards = listSets(party.board)[0];
    const partyPath = `parties/${gameId}`;
    const path = answerPath(gameId, party.round, host);
    const own = clientRef(host, `${path}/attempt`);

    // Set a future window explicitly so this check is deterministic even with a
    // slow functions emulator. All actual answer writes use server timestamps.
    const future = Date.now() + 30_000;
    await db.ref(partyPath).update({
      startsAt: future,
      endsAt: future + 10_000,
      acceptUntil: future + 10_500,
    });
    await deny(set(own, guess(cards)));

    const now = Date.now();
    await db.ref(partyPath).update({
      startsAt: now - 1000,
      endsAt: now + 60_000,
      acceptUntil: now + 60_500,
      [`players/${eliminated.uid}`]: { lives: 0, eliminatedRound: 1 },
    });

    await deny(set(clientRef(guest, `${path}/forged`), guess(cards)));
    await deny(set(own, guess(cards, now - 100)));
    await deny(set(own, guess(["0000", "0001", "9999"])));
    await deny(set(own, { ...guess(cards), extra: true }));
    await deny(
      set(
        clientRef(host, `${answerPath(gameId, 2, host)}/future`),
        guess(cards),
      ),
    );
    await deny(
      set(
        clientRef(eliminated, `${answerPath(gameId, 1, eliminated)}/guess`),
        guess(cards),
      ),
    );
    await deny(
      set(
        clientRef(outsider, `${answerPath(gameId, 1, outsider)}/guess`),
        guess(cards),
      ),
    );
    await deny(
      set(clientRef(host, `gameData/${gameId}/events/legacy`), {
        ...guess(cards),
        user: host.uid,
      }),
    );

    await set(own, guess(cards));
    const saved = (await get(own)).val();
    assert.ok(Number.isInteger(saved.time));
    assert.deepEqual(await read(`${path}/attempt`), saved);
    await deny(set(own, guess(cards)));
    await deny(remove(own));
    await deny(get(clientRef(guest, path)));
    await deny(get(clientRef(host, `partyAnswers/${gameId}/1`)));
    await deny(get(clientRef(host, `partyLogs/${gameId}`)));
    await deny(set(clientRef(host, `partyLogs/${gameId}/1`), { fake: true }));
    await deny(set(clientRef(host, `${partyPath}/phase`), "done"));
    await assert.rejects(
      advance(outsider, gameId, party),
      /Not a party player/,
    );

    await db.ref(partyPath).update({
      endsAt: now - 1000,
      acceptUntil: now - 500,
    });
    await deny(set(clientRef(host, `${path}/late`), guess(cards)));
  },
);

test(
  "eight concurrent advancement calls resolve and publish exactly once",
  { timeout: 45_000 },
  async () => {
    const players = clients.slice(0, 8);
    const gameId = "concurrent";
    await createRoom(gameId, players);
    const party = await start(gameId);
    const premature = await advance(players[0], gameId, party);
    assert.equal(premature.advanced, false);
    await waitUntil(party.startsAt);
    await Promise.all(players.map((player) => submit(player, gameId, party)));
    await sleep(5);

    const results = await Promise.all(
      players.map((player) => advance(player, gameId, party)),
    );
    assert.equal(results.filter((result) => result.advanced).length, 1);
    const reveal = await read(`parties/${gameId}`);
    assert.equal(reveal.phase, "reveal");
    assert.equal(reveal.round, 1);
    assert.ok(
      Object.values(reveal.players).every((player) => player.lives === 3),
    );
    assert.equal(Object.keys(await read(`partyLogs/${gameId}`)).length, 1);
    assert.equal(
      Object.keys(await read(`partyLogs/${gameId}/1/answers`)).length,
      8,
    );
    await deny(
      set(
        clientRef(players[0], `${answerPath(gameId, 1, players[0])}/reveal`),
        guess(listSets(party.board)[0]),
      ),
    );

    // Repair the private log on a retry without applying life changes again.
    await db.ref(`partyLogs/${gameId}/1`).remove();
    assert.equal((await advance(players[0], gameId, party)).advanced, false);
    assert.equal(
      Object.keys(await read(`partyLogs/${gameId}/1/answers`)).length,
      8,
    );
    await waitUntil(reveal.resolvedAt + PARTY_CONFIG.revealMs);
    const nextResults = await Promise.all(
      players.map((player) => advance(player, gameId, reveal)),
    );
    assert.equal(nextResults.filter((result) => result.advanced).length, 1);
    const next = await read(`parties/${gameId}`);
    assert.equal(next.phase, "live");
    assert.equal(next.round, 2);
    assert.notDeepEqual(next.board, party.board);
    assert.equal((await advance(players[0], gameId, party)).advanced, false);
    assert.equal(Object.keys(await read(`partyLogs/${gameId}`)).length, 1);
  },
);

test(
  "a complete three-player game reaches the correct winner",
  { timeout: 150_000 },
  async () => {
    const [winner, runnerUp, third] = clients;
    const gameId = "complete";
    await createRoom(gameId, [winner, runnerUp, third]);
    let party = await start(gameId);

    for (let round = 1; round <= 6; round++) {
      assert.equal(party.round, round);
      assert.equal(party.phase, "live");
      await waitUntil(party.startsAt);
      await submit(winner, gameId, party);
      if (round > 3) await sleep(150);
      await submit(runnerUp, gameId, party);

      if (round <= 3) {
        // With three active players, nobody can advance until the grace period
        // ends because the third player has not answered.
        await waitUntil(party.acceptUntil);
      } else {
        // The last two have both answered; no need to wait for the deadline.
        await sleep(5);
      }

      assert.equal((await advance(winner, gameId, party)).advanced, true);
      party = await read(`parties/${gameId}`);
      assert.equal(party.players[winner.uid].lives, 3);

      if (round <= 3) {
        assert.equal(party.players[third.uid].lives, 3 - round);
        assert.equal(party.players[runnerUp.uid].lives, 3);
      } else {
        assert.equal(party.players[third.uid].eliminatedRound, 3);
        assert.equal(party.players[runnerUp.uid].lives, 6 - round);
      }

      if (round < 6) {
        assert.equal(party.phase, "reveal");
        await waitUntil(party.resolvedAt + PARTY_CONFIG.revealMs);
        assert.equal((await advance(winner, gameId, party)).advanced, true);
        party = await read(`parties/${gameId}`);
        if (round === 3) {
          await waitUntil(party.startsAt);
          await deny(
            set(
              clientRef(
                third,
                `${answerPath(gameId, party.round, third)}/eliminated`,
              ),
              guess(listSets(party.board)[0]),
            ),
          );
        }
      }
    }

    assert.equal(party.phase, "done");
    assert.equal(party.winner, winner.uid);
    assert.equal(await read(`games/${gameId}/status`), "done");
    assert.equal(await read(`games/${gameId}/endedAt`), party.resolvedAt);
    assert.equal(Object.keys(await read(`partyLogs/${gameId}`)).length, 6);
    assert.equal(await read(`partyLogs/${gameId}/6/result/winner`), winner.uid);
    assert.equal(await read(`userStats/${winner.uid}/party`), null);
    const stale = await advance(runnerUp, gameId, { ...party, phase: "live" });
    assert.equal(stale.advanced, false);
    assert.equal(stale.phase, "done");
  },
);
