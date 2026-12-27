import { describe, expect, it } from "vitest";

import { checkSet, findSet, generateDeck } from "../functions/src/game";
import {
  type VersusState,
  applyVersusAction,
  createVersusState,
} from "../functions/src/versus";
import {
  canPlayVersus,
  isSubmissionPending,
  progressPercent,
  raceStandings,
} from "../src/versus";

const deck = ["0000", "0001", "0002", "1110", "1111", "1112"];
const first = ["0000", "0001", "0002"] as [string, string, string];

function guess(
  state: VersusState,
  uid: string,
  cards: [string, string, string],
  now = 1001,
) {
  return applyVersusAction(
    state,
    uid,
    {
      action: "guess",
      cards,
      revision: state.race.players[uid].revision,
    },
    now,
  );
}

function seeded(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe("versus race", () => {
  it("starts identical but independent boards, preserving the shuffled deck", () => {
    const initial = generateDeck(seeded(1));
    const race = createVersusState(initial, ["a", "b"], 1000);
    expect(race.private.a.deck).toEqual(initial);
    expect(race.private.b.deck).toEqual(initial);
    expect(race.private.a.deck).not.toBe(race.private.b.deck);
    expect(race.boards.a.cards).toEqual(race.boards.b.cards);
    const cards = findSet(race.boards.a.cards!, "normal") as [
      string,
      string,
      string,
    ];
    const played = guess(race, "a", cards).state;
    expect(played.race.players.a.remaining).toBe(78);
    expect(played.race.players.b.remaining).toBe(81);
    expect(played.boards.b).toEqual(race.boards.b);
    expect(played.private.b).toEqual(race.private.b);
    expect(race.race.players.a.remaining).toBe(81);
    expect(guess(played, "b", cards).outcome).toBe("correct");
    const reversed = guess(
      race,
      "a",
      [...cards].reverse() as [string, string, string],
    ).state;
    expect(reversed.boards.a).toEqual(played.boards.a);
  });

  it("rejects duplicate, wrong, and hidden cards without consuming the deck", () => {
    const state = createVersusState(generateDeck(seeded(17)), ["a", "b"], 1000);
    const shown = state.boards.a.cards!;
    const hidden = state.private.a.deck!.slice(state.private.a.boardSize);
    let fake: [string, string, string] | undefined;
    for (let i = 1; i < shown.length; i++) {
      for (let j = i + 1; j < shown.length; j++) {
        if (!checkSet(shown[0], shown[i], shown[j]))
          fake = [shown[0], shown[i], shown[j]];
      }
    }
    expect(fake).toBeDefined();
    const invalid: [string, string, string][] = [
      fake!,
      [shown[0], shown[0], shown[1]],
      [shown[0], shown[1], hidden[0]],
    ];
    for (const cards of invalid) {
      const result = guess(state, "a", cards);
      expect(result.outcome).toBe("wrong");
      expect(result.state.race.players.a.wrongCount).toBe(1);
      expect(result.state.race.players.a.remaining).toBe(81);
      expect(result.state.private.a).toEqual(state.private.a);
      expect(result.state.boards.a.cards).toEqual(shown);
    }
  });

  it("does not accept guesses before the server start or from stale revisions", () => {
    const state = createVersusState(deck, ["a", "b"], 1000);
    expect(guess(state, "a", first, 999).outcome).toBe("not-started");
    const next = guess(state, "a", first).state;
    expect(
      applyVersusAction(
        next,
        "a",
        {
          action: "guess",
          cards: first,
          revision: 0,
        },
        1002,
      ),
    ).toEqual({ state: next, outcome: "stale" });
    expect(guess(state, "b", first, 1000).outcome).toBe("correct");
  });

  it("expands boards with no set and makes progress through the full shuffle", () => {
    let state: VersusState | undefined;
    for (let seed = 0; seed < 1000; seed++) {
      const race = createVersusState(
        generateDeck(seeded(seed)),
        ["a", "b"],
        1000,
      );
      if (race.boards.a.cards!.length > 12) {
        state = race;
        break;
      }
    }
    expect(state).toBeDefined();
    let race = state!;
    while (race.race.players.a.status === "racing") {
      const cards = findSet(race.boards.a.cards!, "normal") as [
        string,
        string,
        string,
      ];
      expect(cards).not.toBeNull();
      race = guess(race, "a", cards).state;
    }
    expect(findSet(race.private.a.deck ?? [], "normal")).toBeNull();
    expect(race.race.winner).toBe("a");
    expect(race.race.phase).toBe("live");
    expect(race.race.players.a.finishedAt).toBe(1001);
  });

  it("finishes with residual cards and ranks subsequent finishers independently", () => {
    const state = createVersusState([...first, "0120"], ["a", "b", "c"], 1000);
    const one = guess(state, "b", first, 2000).state;
    expect(one.race.players.b).toMatchObject({
      status: "finished",
      remaining: 1,
      place: 1,
      finishedAt: 2000,
    });
    expect(one.race.winner).toBe("b");
    expect(one.race.phase).toBe("live");
    const two = guess(one, "a", first, 3000).state;
    expect(two.race.players.a.place).toBe(2);
    const done = applyVersusAction(two, "c", { action: "forfeit" }, 4000).state;
    expect(done.race.phase).toBe("done");
    expect(done.race.endedAt).toBe(4000);
    expect(done.race.winner).toBe("b");
    expect(done.race.players.c.status).toBe("forfeited");
    expect(guess(done, "a", first).outcome).toBe("inactive");
    expect(raceStandings(done.race.players).map(([uid]) => uid)).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(progressPercent(done.race.players.b)).toBe(100);
  });

  it("does not invent a winner if everyone forfeits", () => {
    const state = createVersusState(deck, ["a", "b"], 1000);
    const one = applyVersusAction(
      state,
      "a",
      { action: "forfeit" },
      1100,
    ).state;
    const done = applyVersusAction(one, "b", { action: "forfeit" }, 1200).state;
    expect(done.race.phase).toBe("done");
    expect(done.race.winner).toBeUndefined();
  });

  it("uses only matching board revisions and a server clock for input", () => {
    const state = createVersusState(deck, ["a", "b"], 1000);
    const { race, boards } = state;
    expect(canPlayVersus(race, race.players.a, boards.a, null)).toBe(false);
    expect(canPlayVersus(race, race.players.a, boards.a, 999)).toBe(false);
    expect(canPlayVersus(race, race.players.a, boards.a, 1000)).toBe(true);
    const next = guess(state, "a", first).state;
    expect(canPlayVersus(next.race, next.race.players.a, boards.a, 1001)).toBe(
      false,
    );
    expect(
      canPlayVersus(next.race, next.race.players.a, next.boards.a, 1001),
    ).toBe(true);
  });
});

describe("submission acknowledgement", () => {
  it("locks until both the private board and the player revision agree", () => {
    expect(isSubmissionPending(4, true, 4)).toBe(true);
    expect(isSubmissionPending(4, false, 5)).toBe(true);
    expect(isSubmissionPending(4, true, 5)).toBe(false);
    expect(isSubmissionPending(null, true, 5)).toBe(false);
  });
});
