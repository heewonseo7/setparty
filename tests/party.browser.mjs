import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const projectId = "demo-setparty";
const url = "http://127.0.0.1:5173";

if (
  !process.env.FIREBASE_DATABASE_EMULATOR_HOST ||
  !process.env.FIREBASE_AUTH_EMULATOR_HOST
)
  throw new Error("Run this test with the Firebase emulator suite.");

const require = createRequire(
  new URL("../functions/package.json", import.meta.url),
);
const adminApp = require("firebase-admin/app");
const adminDatabase = require("firebase-admin/database");
const { listSets } = require("../functions/lib/party.js");
const { checkSet } = require("../functions/lib/game.js");

async function until(read, description, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(75);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

function wrongTriple(board) {
  for (let i = 0; i < board.length; i++)
    for (let j = i + 1; j < board.length; j++)
      for (let k = j + 1; k < board.length; k++)
        if (!checkSet(board[i], board[j], board[k]))
          return [board[i], board[j], board[k]];
  throw new Error("Board has no wrong guess");
}

async function clickCards(page, cards) {
  for (const card of cards)
    await page
      .getByTestId("party-board")
      .locator(`[data-card="${card}"]`)
      .click();
}

async function pressCards(page, board, cards) {
  await page.getByTestId("party-status").click();
  for (const card of cards)
    await page.keyboard.press("123qweasdzxc"[board.indexOf(card)]);
}

function waitStatus(page, pattern) {
  return page
    .getByTestId("party-status")
    .filter({ hasText: pattern })
    .waitFor();
}

async function wholeBoardVisible(page, cards) {
  await page.waitForFunction((ids) => {
    const board = document.querySelector('[data-testid="party-board"]');
    if (!board) return false;
    const bounds = board.firstElementChild.getBoundingClientRect();
    return (
      bounds.top >= 0 &&
      bounds.bottom <= window.innerHeight + 1 &&
      bounds.left >= 0 &&
      bounds.right <= window.innerWidth + 1 &&
      ids.every((id) => {
        const card = board.querySelector(`[data-card="${id}"]`);
        if (!card || getComputedStyle(card).visibility !== "visible")
          return false;
        const rect = card.getBoundingClientRect();
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.left >= bounds.left - 1 &&
          rect.right <= bounds.right + 1 &&
          rect.top >= bounds.top - 1 &&
          rect.bottom <= bounds.bottom + 1
        );
      })
    );
  }, cards);
}

test(
  "three browser sessions finish a party, recover after reload, and rematch",
  { timeout: 180000 },
  async (t) => {
    const admin = adminApp.initializeApp(
      {
        projectId,
        databaseURL: `https://${projectId}.firebaseio.com`,
      },
      "browser-test",
    );
    const db = adminDatabase.getDatabase(admin);
    const read = async (path) => (await db.ref(path).once("value")).val();
    const server = spawn(
      process.execPath,
      [
        "node_modules/vite/bin/vite.js",
        "preview",
        "--host",
        "127.0.0.1",
        "--port",
        "5173",
        "--strictPort",
      ],
      { stdio: "inherit" },
    );
    t.after(async () => {
      server.kill();
      await adminApp.deleteApp(admin);
    });
    await until(async () => {
      try {
        return (await fetch(url)).ok;
      } catch {
        return false;
      }
    }, "Vite preview");
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const pages = await Promise.all(
      Array.from({ length: 3 }, async () => {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
        });
        await context.addInitScript(() => {
          localStorage.setItem("welcome-v2", "returning-user");
          localStorage.setItem("volume", "off");
        });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on("pageerror", (error) => t.diagnostic(error.message));
        return page;
      }),
    );
    const [host, guest, spectator] = pages;

    try {
      await host.goto(url);
      await host.getByRole("button", { name: "Create room" }).click();
      await host.waitForURL("**/room/*");
      const gameId = new URL(host.url()).pathname.split("/").at(-1);
      await host
        .getByRole("radiogroup", { name: "Game mode" })
        .locator('input[value="party"]')
        .check();
      await host
        .getByRole("radiogroup", { name: "Party speed" })
        .locator('input[value="chill"]')
        .check();
      await until(
        async () => (await read(`games/${gameId}`))?.partySpeed === "chill",
        "chill speed",
      );
      // Chill gives the test sufficient time for a full page refresh mid-round.
      const start = host
        .getByRole("button")
        .filter({ hasText: /^Start game$/i });
      assert.equal(await start.isEnabled(), false);
      await guest.goto(host.url());
      await spectator.goto(host.url());
      await until(
        async () =>
          Object.keys((await read(`games/${gameId}/users`)) ?? {}).length === 3,
        "three joined players",
      );
      await start.click();
      await Promise.all(pages.map((page) => page.waitForURL("**/game/*")));
      await Promise.all([
        host.setViewportSize({ width: 1280, height: 720 }),
        guest.setViewportSize({ width: 390, height: 844 }),
        spectator.setViewportSize({ width: 1280, height: 720 }),
      ]);
      await host.getByTestId("party-board").waitFor();
      const chat = await host.getByTestId("game-chat-panel").boundingBox();
      const board = await host.getByTestId("party-board").boundingBox();
      assert.ok(
        chat.x >= board.x + board.width,
        "party chat remains on the right",
      );

      const partyPath = `parties/${gameId}`;
      const room = await read(`games/${gameId}`);
      const first = await read(partyPath);
      assert.equal(first.endsAt - first.startsAt, 20000);
      assert.equal(await read(`gameData/${gameId}`), null);

      const finding = /Find any set before the timer ends/;
      const submitted = /Set submitted/;
      async function liveRound(round) {
        const party = await until(async () => {
          const current = await read(partyPath);
          return current?.round === round && current.phase === "live"
            ? current
            : null;
        }, `live round ${round}`);
        await Promise.all(
          [host, guest].map((page) => waitStatus(page, finding)),
        );
        await Promise.all(
          [host, guest].map((page) => wholeBoardVisible(page, party.board)),
        );
        return party;
      }
      async function result(round) {
        return until(
          async () => {
            const current = await read(partyPath);
            return current?.round === round && current.phase !== "live"
              ? current
              : null;
          },
          `result of round ${round}`,
          35000,
        );
      }

      await liveRound(1);
      const desktopBoard = await host.getByTestId("party-board").boundingBox();
      const desktopTimer = await host.getByTestId("party-timer").boundingBox();
      const desktopPlayers = await host
        .getByTestId("party-players")
        .boundingBox();
      assert.ok(
        [desktopTimer, desktopPlayers].every(
          (box) => box.x >= desktopBoard.x + desktopBoard.width,
        ),
        "party timer and lives are to the right of the full board",
      );
      assert.equal(
        await host.evaluate(
          () => document.documentElement.scrollHeight <= window.innerHeight + 1,
        ),
        true,
        "party does not require page scrolling on a short laptop screen",
      );
      const mobileTimer = await guest.getByTestId("party-timer").boundingBox();
      const mobileBoard = await guest.getByTestId("party-board").boundingBox();
      const mobilePlayers = await guest
        .getByTestId("party-players")
        .boundingBox();
      assert.ok(
        mobileTimer.y < mobileBoard.y &&
          mobileBoard.y + mobileBoard.height <= mobilePlayers.y,
        "mobile timer is above the full board and players are below",
      );
      for (const page of pages) {
        const toggle = page
          .getByTestId("game-chat-panel")
          .getByRole("button", { name: "Game chat" });
        assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      }
      await clickCards(host, wrongTriple(first.board));
      await waitStatus(host, /Wrong guesses: 1/);
      await host.reload();
      await waitStatus(host, /Wrong guesses: 1/);
      const cards = listSets(first.board)[0];
      await clickCards(host, cards);
      await waitStatus(host, submitted);
      await host.reload();
      await waitStatus(host, submitted);
      await pressCards(guest, first.board, cards);
      await waitStatus(guest, submitted);
      const roundOne = await result(1);
      assert.equal(roundOne.lastResult.players[room.host].wrongCount, 1);
      assert.equal(roundOne.players[room.host].lives, 3);
      assert.deepEqual(
        Object.values(roundOne.players)
          .map((p) => p.lives)
          .sort(),
        [2, 3, 3],
      );
      await spectator
        .getByRole("heading", { name: /Sets on the board/ })
        .waitFor();
      const reveal = await spectator.getByTestId("party-reveal").boundingBox();
      const revealBoard = await spectator
        .getByTestId("party-board")
        .boundingBox();
      assert.ok(
        reveal.x >= revealBoard.x + revealBoard.width,
        "revealed sets stay in the sidebar rather than pushing the board down",
      );

      for (let round = 2; round <= 3; round++) {
        const party = await liveRound(round);
        const cards = listSets(party.board)[0];
        await Promise.all([clickCards(host, cards), clickCards(guest, cards)]);
        const resolved = await result(round);
        assert.deepEqual(
          Object.values(resolved.players)
            .map((p) => p.lives)
            .sort(),
          [3 - round, 3, 3],
        );
      }

      for (let round = 4; round <= 6; round++) {
        const party = await liveRound(round);
        await waitStatus(spectator, /Eliminated/);
        await spectator
          .getByRole("textbox", { name: "Chat message" })
          .waitFor();
        await host.getByRole("heading", { name: /Final two/ }).waitFor();
        const cards = listSets(party.board)[0];
        await clickCards(host, cards);
        await waitStatus(host, submitted);
        await sleep(250);
        await clickCards(guest, cards);
        const resolved = await result(round);
        assert.equal(resolved.players[room.host].lives, 3);
        assert.deepEqual(
          Object.values(resolved.players)
            .map((p) => p.lives)
            .sort(),
          [0, 6 - round, 3],
        );
      }

      await waitStatus(host, "You won!");
      await waitStatus(guest, "Game over");
      const finished = await read(partyPath);
      assert.equal(finished.winner, room.host);
      await until(
        async () => (await read(`games/${gameId}`)).status === "done",
        "completed room",
      );

      await Promise.all(
        pages.map((page) =>
          page.getByRole("button", { name: "Play Again" }).click(),
        ),
      );
      await Promise.all(
        pages.map((page) => page.waitForURL(`**/room/${gameId}-1`)),
      );
      const rematch = await until(async () => {
        const game = await read(`games/${gameId}-1`);
        return Object.keys(game?.users ?? {}).length === 3 ? game : null;
      }, "all players in rematch");
      assert.equal(rematch.mode, "party");
      assert.equal(rematch.partySpeed, "chill");
      assert.equal(rematch.status, "waiting");
    } catch (error) {
      for (const [index, page] of pages.entries()) {
        t.diagnostic(
          `Player ${index + 1} (${page.url()}): ${await page
            .locator("body")
            .innerText()
            .catch(() => "No page")}`,
        );
      }
      throw error;
    }
  },
);
