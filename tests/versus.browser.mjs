import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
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

async function screenshot(page, name) {
  const directory = process.env.UI_SCREENSHOT_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, name + ".png"),
    fullPage: true,
  });
}

async function checkArtwork(page) {
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('img[src^="/brand/"]')];
    return (
      images.length > 0 &&
      images.every((image) => image.complete && image.naturalWidth > 0)
    );
  });
}

async function until(read, description, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(75);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

test(
  "two browsers race independent decks, refresh, finish, and rematch",
  { timeout: 240000 },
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
      Array.from({ length: 2 }, async () => {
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
    const [host, guest] = pages;

    try {
      await host.goto(url);
      await host.getByRole("heading", { name: "setparty", level: 1 }).waitFor();
      assert.equal(
        await host
          .locator("body")
          .evaluate((element) => getComputedStyle(element).backgroundColor),
        "rgb(255, 255, 255)",
      );
      await checkArtwork(host);
      assert.equal(
        await host.getByRole("link", { name: "setparty home" }).count(),
        0,
        "the homepage has a single wordmark",
      );
      assert.equal(
        await host
          .getByRole("banner")
          .evaluate((header) => getComputedStyle(header).borderBottomWidth),
        "0px",
      );
      assert.equal(
        await host.getByRole("table").count(),
        0,
        "game history stays off the main menu",
      );
      const modePicker = host.getByRole("radiogroup", {
        name: "Choose a game mode",
      });
      const modeStyles = [
        {
          name: "Classic",
          fill: "rgb(223, 238, 220)",
          text: "rgb(50, 114, 62)",
        },
        {
          name: "Versus",
          fill: "rgb(247, 222, 219)",
          text: "rgb(180, 58, 53)",
        },
        {
          name: "Party",
          fill: "rgb(236, 222, 243)",
          text: "rgb(132, 61, 158)",
        },
      ];
      assert.equal(await modePicker.locator("img").count(), 0);
      for (const active of modeStyles) {
        await modePicker.getByRole("radio", { name: active.name }).check();
        await host.mouse.move(0, 0);
        for (const mode of modeStyles) {
          const style = await modePicker
            .getByRole("radio", { name: mode.name })
            .evaluate((input) => {
              const style = getComputedStyle(input.closest("label"));
              return {
                background: style.backgroundColor,
                text: style.color,
                border: style.borderTopColor,
              };
            });
          const selected = mode === active;
          assert.deepEqual(style, {
            background: selected ? mode.fill : "rgb(252, 252, 252)",
            text: selected ? mode.text : "rgb(69, 75, 85)",
            border: selected ? mode.text : "rgb(105, 113, 124)",
          });
        }
        assert.equal(
          await host
            .getByRole("button", { name: "Create room" })
            .evaluate((button) => getComputedStyle(button).backgroundColor),
          "rgb(59, 87, 166)",
          "the primary action stays cobalt in every mode",
        );
        if (active.name === "Versus")
          await host
            .getByText("Race to finish your own deck.", { exact: true })
            .waitFor();
        if (active.name !== "Classic")
          await screenshot(host, `lobby-${active.name.toLowerCase()}-desktop`);
      }
      await modePicker.getByRole("radio", { name: "Classic" }).check();
      await host.mouse.move(0, 0);
      await screenshot(host, "lobby-desktop");
      const hero = host.getByRole("img", {
        name: "Twelve cards with a valid set of three highlighted",
      });
      const artwork = await hero.evaluate(async (image) => {
        const response = await fetch(image.src);
        const svg = new DOMParser().parseFromString(
          await response.text(),
          "image/svg+xml",
        );
        return [...svg.querySelectorAll("[data-card]")].map((card) => ({
          id: card.getAttribute("data-card"),
          selected: card.getAttribute("data-selected") === "true",
          opacity: Number(card.getAttribute("opacity")),
        }));
      });
      assert.equal(artwork.length, 12);
      assert.equal(new Set(artwork.map((card) => card.id)).size, 12);
      const selected = artwork.filter((card) => card.selected);
      assert.equal(selected.length, 3);
      assert.equal(listSets(selected.map((card) => card.id)).length, 1);
      assert.ok(selected.every((card) => card.opacity === 1));
      assert.ok(
        artwork
          .filter((card) => !card.selected)
          .every((card) => card.opacity > 0 && card.opacity < 1),
      );
      assert.equal(await hero.getAttribute("tabindex"), null);
      assert.equal(
        await hero.evaluate((image) => getComputedStyle(image).pointerEvents),
        "none",
      );

      const settings = host.getByRole("button", {
        name: "Settings",
        exact: true,
      });
      await settings.click();
      assert.equal(
        await settings.locator(".MuiTouchRipple-root").count(),
        0,
        "button clicks do not create a ripple",
      );
      await host
        .getByRole("menuitem", { name: "Public games", exact: true })
        .click();
      const gameBrowser = host.getByRole("dialog", { name: "Games" });
      await gameBrowser
        .getByRole("button", { name: "Create public game" })
        .waitFor();
      await gameBrowser.getByRole("tab", { name: "Your games" }).click();
      await gameBrowser
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await gameBrowser.waitFor({ state: "hidden" });
      await settings.click();
      await host
        .getByRole("menuitem", { name: "Lobby chat", exact: true })
        .click();
      const chat = host.getByRole("dialog", { name: "Lobby chat" });
      await chat.getByRole("button", { name: "Close", exact: true }).click();
      await chat.waitFor({ state: "hidden" });
      await host
        .getByRole("link", { name: "How to play", exact: true })
        .click();
      await host.getByRole("heading", { name: "How to play" }).waitFor();
      assert.equal(
        (
          await host.getByRole("link", { name: "setparty home" }).textContent()
        ).trim(),
        "set party",
      );
      assert.equal(
        await host.getByText("✓ Valid set", { exact: true }).count(),
        2,
      );
      await checkArtwork(host);
      await screenshot(host, "help-desktop");
      await host.getByRole("link", { name: "Play now" }).click();
      await host.getByRole("heading", { name: "setparty", level: 1 }).waitFor();
      // Check the room-code flow on a narrow screen; restore desktop before playing.
      await guest.setViewportSize({ width: 390, height: 844 });
      await host.getByRole("button", { name: "Create room" }).click();
      await host.waitForURL("**/room/*");
      const gameId = new URL(host.url()).pathname.split("/").at(-1);
      await host.getByRole("heading", { name: "Waiting room" }).waitFor();
      await host
        .getByRole("heading", { name: "Players", exact: true })
        .waitFor();
      const roomModes = host.getByRole("radiogroup", { name: "Game mode" });
      assert.deepEqual(
        await roomModes
          .locator("input")
          .evaluateAll((inputs) => inputs.map((input) => input.value)),
        ["normal", "versus", "party", "setjr", "setchain", "ultraset"],
      );
      await host
        .getByRole("radiogroup", { name: "Game mode" })
        .locator('input[value="versus"]')
        .check();
      await until(
        async () => (await read(`games/${gameId}/mode`)) === "versus",
        "versus mode",
      );

      const start = host
        .getByRole("button")
        .filter({ hasText: /^Start game$/i });
      assert.equal(await start.isEnabled(), false);
      const code = await host.getByTestId("room-code").textContent();
      const waitingChat = await host
        .getByTestId("game-chat-panel")
        .boundingBox();
      const roomCode = await host.getByTestId("room-code").boundingBox();
      assert.ok(
        waitingChat.x > roomCode.x + roomCode.width,
        "waiting room chat is on the right",
      );
      await screenshot(host, "waiting-room-desktop");
      await guest.goto(url);
      await guest
        .getByRole("heading", { name: "setparty", level: 1 })
        .waitFor();
      assert.equal(
        await guest
          .locator("body")
          .evaluate((element) => element.scrollWidth <= window.innerWidth),
        true,
        "lobby has no mobile horizontal overflow",
      );
      await checkArtwork(guest);
      const mobileHero = await guest
        .getByRole("img", {
          name: "Twelve cards with a valid set of three highlighted",
        })
        .boundingBox();
      assert.ok(mobileHero.width > 0 && mobileHero.width <= 390);
      await screenshot(guest, "lobby-mobile");
      await guest
        .getByRole("textbox", { name: "Room code" })
        .fill(code.toLowerCase());
      await guest.getByRole("button", { name: "Join", exact: true }).click();
      await guest.waitForURL("**/room/*");
      await guest.getByRole("heading", { name: "Waiting room" }).waitFor();
      const mobilePlayers = await guest
        .getByRole("heading", { name: "Players", exact: true })
        .boundingBox();
      const mobileSettings = await guest
        .getByRole("heading", { name: "Game mode", exact: true })
        .boundingBox();
      const mobileWaitingChat = await guest
        .getByTestId("game-chat-panel")
        .boundingBox();
      assert.ok(
        mobilePlayers.y < mobileSettings.y &&
          mobileSettings.y < mobileWaitingChat.y,
        "mobile lobby keeps players above settings and chat below",
      );
      assert.equal(
        await guest
          .locator("body")
          .evaluate((element) => element.scrollWidth <= window.innerWidth),
        true,
        "waiting room has no mobile horizontal overflow",
      );
      await guest.setViewportSize({ width: 1280, height: 900 });
      assert.equal(new URL(guest.url()).pathname, new URL(host.url()).pathname);
      await until(
        async () =>
          Object.keys((await read(`games/${gameId}/users`)) ?? {}).length === 2,
        "two joined players",
      );
      await start.click();
      await Promise.all(pages.map((page) => page.waitForURL("**/game/*")));
      const room = await read(`games/${gameId}`);
      const hostUid = room.host;
      const guestUid = Object.keys(room.users).find((uid) => uid !== hostUid);
      const racePath = `versus/${gameId}/race`;
      const readBoard = (uid) => read(`versus/${gameId}/boards/${uid}`);
      async function ready(page, revision) {
        await page
          .locator(
            `[data-testid="versus-board"][data-revision="${revision}"][data-ready="true"]`,
          )
          .waitFor();
      }
      async function currentPlayer(uid) {
        return (await read(racePath)).players[uid];
      }
      async function waitRevision(uid, revision) {
        await until(
          async () => (await currentPlayer(uid)).revision === revision,
          `player revision ${revision}`,
        );
      }
      async function pressCards(page, board, cards) {
        await page.getByTestId("versus-status").click();
        for (const card of cards) {
          await page.keyboard.press(
            "123qweasdzxcrtyfghvbnuiojkl"[board.indexOf(card)],
          );
        }
      }
      async function clickCards(page, cards) {
        for (const card of cards) {
          await page
            .getByTestId("versus-board")
            .locator(`[data-card="${card}"]`)
            .click();
        }
      }
      async function wholeBoardVisible(
        page,
        cards,
        { horizontal = false, landscape = false } = {},
      ) {
        await page.waitForFunction(
          ({ ids, horizontal, landscape }) => {
            const board = document.querySelector(
              '[data-testid="versus-board"]',
            );
            if (!board) return false;
            const bounds = board.firstElementChild.getBoundingClientRect();
            const rects = ids.map((id) => {
              const card = board.querySelector(`[data-card="${id}"]`);
              if (!card || getComputedStyle(card).visibility !== "visible")
                return null;
              return card.getBoundingClientRect();
            });
            if (rects.some((rect) => !rect)) return false;
            const [first, second] = rects;
            return (
              bounds.top >= 0 &&
              bounds.bottom <= window.innerHeight + 1 &&
              bounds.left >= 0 &&
              bounds.right <= window.innerWidth + 1 &&
              (horizontal
                ? first.height > first.width
                : first.width > first.height) &&
              (landscape
                ? Math.abs(first.left - second.left) < 2 &&
                  second.top > first.top
                : Math.abs(first.top - second.top) < 2 &&
                  second.left > first.left) &&
              rects.every(
                (rect) =>
                  rect.width > 0 &&
                  rect.height > 0 &&
                  rect.left >= bounds.left - 1 &&
                  rect.right <= bounds.right + 1 &&
                  rect.top >= bounds.top - 1 &&
                  rect.bottom <= bounds.bottom + 1,
              )
            );
          },
          { ids: cards, horizontal, landscape },
        );
      }
      async function checkProgress(page, sets, remaining) {
        const self = page
          .getByTestId("versus-racer")
          .filter({ hasText: "(You)" });
        await self
          .getByTestId("versus-sets-found")
          .filter({ hasText: new RegExp(`^${sets}$`) })
          .waitFor();
        await self
          .getByTestId("versus-cards-left")
          .filter({ hasText: new RegExp(`^${remaining}$`) })
          .waitFor();
      }
      await Promise.all([ready(host, 0), ready(guest, 0)]);
      const original = await readBoard(hostUid);
      assert.deepEqual(original, await readBoard(guestUid));
      await host.setViewportSize({ width: 1280, height: 720 });
      await wholeBoardVisible(host, original.cards);
      const raceChat = await host.getByTestId("game-chat-panel").boundingBox();
      const raceBoard = await host.getByTestId("versus-board").boundingBox();
      const raceTimer = await host.getByTestId("versus-timer").boundingBox();
      const raceStandings = await host
        .getByTestId("versus-leaderboard")
        .boundingBox();
      assert.ok(
        [raceChat, raceTimer, raceStandings].every(
          (box) => box.x >= raceBoard.x + raceBoard.width,
        ),
        "versus timer, standings and chat are to the right of the board",
      );
      assert.equal(
        await host
          .getByTestId("versus-leaderboard")
          .getByRole("progressbar")
          .count(),
        0,
      );
      await screenshot(host, "versus-desktop");

      // Chat is available without occupying a large panel during a race.
      const hostChat = host.getByTestId("game-chat-panel");
      const guestChat = guest.getByTestId("game-chat-panel");
      const hostToggle = hostChat.getByRole("button", { name: "Game chat" });
      const guestToggle = guestChat.getByRole("button", { name: "Game chat" });
      const hostInput = hostChat.getByRole("textbox", { name: "Chat message" });
      const guestInput = guestChat.getByRole("textbox", {
        name: "Chat message",
      });
      assert.equal(await hostToggle.getAttribute("aria-expanded"), "false");
      assert.equal(await guestToggle.getAttribute("aria-expanded"), "false");
      assert.equal(await hostInput.count(), 0);
      assert.ok(raceChat.height < 80, "collapsed chat takes only one row");
      await hostToggle.click();
      await hostInput.waitFor();
      assert.equal(await hostToggle.getAttribute("aria-expanded"), "true");
      await hostInput.fill("Good luck!");
      await hostToggle.click();
      assert.equal(await hostInput.count(), 0);
      await hostToggle.click();
      assert.equal(await hostInput.inputValue(), "Good luck!");
      await hostInput.press("Enter");
      await guestToggle.click();
      await guestInput.waitFor();
      await guestChat.getByText("Good luck!").waitFor();
      await Promise.all([hostToggle.click(), guestToggle.click()]);
      await wholeBoardVisible(host, original.cards);

      // Both orientation controls must remeasure the board, even when the
      // window has not changed size. Restore the original keyboard layout.
      for (const [key, horizontal, landscape] of [
        [";", true, false],
        ["'", true, true],
        [";", false, true],
        ["'", false, false],
      ]) {
        await host.keyboard.press(key);
        await wholeBoardVisible(host, original.cards, {
          horizontal,
          landscape,
        });
      }
      await guest.setViewportSize({ width: 390, height: 844 });
      await wholeBoardVisible(guest, original.cards);
      const mobileTimer = await guest.getByTestId("versus-timer").boundingBox();
      const mobileBoard = await guest.getByTestId("versus-board").boundingBox();
      const mobileStandings = await guest
        .getByTestId("versus-leaderboard")
        .boundingBox();
      assert.ok(
        mobileTimer.y < mobileBoard.y &&
          mobileBoard.y + mobileBoard.height <= mobileStandings.y,
        "mobile timer, board and standings appear in that order",
      );
      assert.equal(
        await guest
          .locator("body")
          .evaluate((element) => element.scrollWidth <= window.innerWidth),
        true,
        "versus has no mobile horizontal overflow",
      );
      await screenshot(guest, "versus-mobile");
      await guest.setViewportSize({ width: 1280, height: 720 });
      await wholeBoardVisible(guest, original.cards);
      const cards = listSets(original.cards)[0];

      const selectedCard = host
        .getByTestId("versus-board")
        .locator(`[data-card="${cards[0]}"]`);
      await selectedCard.click();
      await host.mouse.move(0, 0);
      await until(
        () =>
          selectedCard.evaluate((element) =>
            getComputedStyle(element).boxShadow.includes("rgb(75, 158, 158)"),
          ),
        "teal selected-card glow",
      );
      await selectedCard.click();
      await host.mouse.move(0, 0);
      await until(
        () =>
          selectedCard.evaluate(
            (element) => getComputedStyle(element).boxShadow === "none",
          ),
        "cleared selection glow",
      );

      // The RTDB revision can arrive before the callable's HTTP response.
      // Do not make the next board wait for an already committed request.
      let releaseResponse;
      const responseGate = new Promise((resolve) => {
        releaseResponse = resolve;
      });
      let held = false;
      const routeGuess = async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        const response = await route.fetch();
        held = true;
        await responseGate;
        await route.fulfill({ response });
      };
      await host.route("**/playVersus", routeGuess);
      try {
        await clickCards(host, cards);
        await waitRevision(hostUid, 1);
        await until(() => held, "held guess response");
        assert.equal((await currentPlayer(hostUid)).setsFound, 1);
        assert.deepEqual(await readBoard(guestUid), original);
        await ready(host, 1);
      } finally {
        releaseResponse();
        await host.unroute("**/playVersus", routeGuess);
      }
      await wholeBoardVisible(host, (await readBoard(hostUid)).cards);
      await checkProgress(host, 1, 78);
      await host.reload();
      await ready(host, 1);
      await checkProgress(host, 1, 78);

      // The guest may submit the exact same set, independently.
      await pressCards(guest, original.cards, cards);
      await waitRevision(guestUid, 1);
      assert.equal((await currentPlayer(guestUid)).setsFound, 1);

      async function solve(page, uid) {
        for (let i = 0; i < 27; i++) {
          const player = await currentPlayer(uid);
          if (player.status !== "racing") return;
          const board = await readBoard(uid);
          await ready(page, board.revision);
          await wholeBoardVisible(page, board.cards);
          const answer = listSets(board.cards)[0];
          assert.ok(answer);
          await pressCards(page, board.cards, answer);
          await waitRevision(uid, board.revision + 1);
        }
        assert.equal((await currentPlayer(uid)).status, "finished");
      }

      await solve(host, hostUid);
      await host
        .getByTestId("versus-status")
        .filter({ hasText: "You won!" })
        .waitFor();
      assert.equal((await read(racePath)).phase, "live");
      await hostInput.waitFor();
      assert.equal(await guestInput.count(), 0);
      await solve(guest, guestUid);
      await guest
        .getByTestId("versus-status")
        .filter({ hasText: "You finished in #2" })
        .waitFor();
      await guestInput.waitFor();
      const race = await read(racePath);
      assert.equal(race.winner, hostUid);
      assert.equal(race.phase, "done");
      assert.equal(race.players[guestUid].place, 2);
      await until(
        async () => (await read(`games/${gameId}/status`)) === "done",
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
        const next = await read(`games/${gameId}-1`);
        return Object.keys(next?.users ?? {}).length === 2 ? next : null;
      }, "rematch");
      assert.equal(rematch.mode, "versus");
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
