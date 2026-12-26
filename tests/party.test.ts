import { describe, expect, it } from "vitest";

import { generateDeck } from "../functions/src/game";
import {
  PARTY_CONFIG,
  countSets,
  difficultyFeatures,
  listSets,
  makeBoard,
  resolveRound,
  roundConfig,
  scorePlayer,
} from "../functions/src/party";
import type {
  CardTriple,
  PartyAttempts,
  PartyPlayer,
} from "../functions/src/party";

const board = [
  "0000",
  "0001",
  "0002",
  "0010",
  "0011",
  "0012",
  "0100",
  "0101",
  "0102",
  "1000",
  "1001",
  "1002",
];
const valid: CardTriple = ["0000", "0001", "0002"];
const wrong: CardTriple = ["0000", "0001", "0010"];
const startsAt = 10_000;
const endsAt = 20_000;

function attempt(timeMs: number, [c1, c2, c3] = valid) {
  return { c1, c2, c3, time: startsAt + timeMs };
}

function score(attempts: PartyAttempts) {
  return scorePlayer(board, attempts, startsAt, endsAt);
}

function resolve(
  players: Record<string, PartyPlayer>,
  answers: Record<string, PartyAttempts> = {},
) {
  return resolveRound({ round: 7, board, players, answers, startsAt, endsAt });
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const schedule = [
  [1, 10, 4, Infinity],
  [2, 10, 4, Infinity],
  [3, 9, 4, Infinity],
  [4, 9, 2, 3],
  [5, 8, 2, 3],
  [6, 8, 2, 3],
  [7, 7, 2, 3],
  [8, 7, 1, 1],
  [9, 6, 1, 1],
  [10, 6, 1, 1],
  [11, 5, 1, 1],
  [100, 5, 1, 1],
];

describe("round configuration", () => {
  it.each(schedule)(
    "configures round %i",
    (round, seconds, minSets, maxSets) => {
      expect(roundConfig(round)).toEqual({
        durationMs: seconds * 1000,
        minSets,
        maxSets,
      });
      expect(roundConfig(round, "chill")).toEqual({
        durationMs: seconds * 2000,
        minSets,
        maxSets,
      });
    },
  );

  it("rejects invalid round numbers", () => {
    for (const round of [0, -1, 1.5, NaN, Infinity])
      expect(() => roundConfig(round)).toThrow(RangeError);
  });
});

describe("board generation", () => {
  it.each([1, 3, 4, 5, 7, 8, 9, 11])(
    "generates boards in the correct band in round %i",
    (round) => {
      const { minSets, maxSets } = roundConfig(round);
      const random = seededRandom(123 + round);
      for (let i = 0; i < 30; i++) {
        const generated = makeBoard(round, "normal", random);
        expect(generated).toHaveLength(PARTY_CONFIG.boardSize);
        expect(new Set(generated).size).toBe(generated.length);
        expect(generated.every((card) => /^[0-2]{4}$/.test(card))).toBe(true);
        expect(countSets(generated)).toBeGreaterThanOrEqual(minSets);
        expect(countSets(generated)).toBeLessThanOrEqual(maxSets);
      }
    },
  );

  it("is deterministic given the same random source", () => {
    expect(makeBoard(8, "normal", seededRandom(42))).toEqual(
      makeBoard(8, "chill", seededRandom(42)),
    );
  });

  it("fails rather than silently lowering difficulty when retries run out", () => {
    expect(() => makeBoard(11, "normal", () => 0)).toThrow(
      "Could not generate a board",
    );
  });

  it("enumerates every set once", () => {
    expect(listSets(valid)).toEqual([valid]);
    expect(countSets(wrong)).toBe(0);
    const deck = generateDeck(seededRandom(42));
    expect(new Set(deck).size).toBe(81);
    expect(countSets(deck)).toBe(1080);
  });

  it("rejects invalid boards", () => {
    expect(() => countSets(["0000", "0000", "0000"])).toThrow();
    expect(() => countSets(["0000", "0001", "9999"])).toThrow();
  });
});

describe("difficulty features", () => {
  it("counts sets by the number of differing attributes", () => {
    const features = difficultyFeatures(generateDeck(seededRandom(7)));
    expect(features.setCount).toBe(1080);
    expect(features.setsByDifferingAttributes).toEqual([108, 324, 432, 216]);
    expect(features.minDifferingAttributes).toBe(1);
    expect(features.attributeCounts).toEqual(
      Array.from({ length: 4 }, () => [27, 27, 27]),
    );
    expect(features.overlappingCards).toBe(81);
  });

  it("distinguishes a near miss from a valid set", () => {
    const almost = difficultyFeatures(["0000", "0001", "0012"]);
    expect(almost.setCount).toBe(0);
    expect(almost.nearMissCount).toBe(1);
    expect(almost.minDifferingAttributes).toBeNull();
    expect(difficultyFeatures(valid).nearMissCount).toBe(0);
  });
});

describe("player scoring", () => {
  const invalidGuesses: CardTriple[] = [
    wrong,
    ["0000", "0000", "0000"],
    ["1100", "1101", "1102"],
    ["0000", "0001", "0003"],
  ];

  it.each(invalidGuesses.map((cards) => [cards] as const))(
    "rejects invalid guess %j",
    (cards) => {
      expect(score({ a: attempt(1000, cards) })).toEqual({
        safe: false,
        wrongCount: 1,
      });
    },
  );

  it("sorts attempts by time and stops at the first valid answer", () => {
    expect(
      score({
        c: attempt(9000, wrong),
        b: attempt(3000),
        a: attempt(1000, wrong),
      }),
    ).toEqual({ safe: true, timeMs: 3000, cards: valid, wrongCount: 1 });
  });

  it("uses attempt IDs to break identical timestamps deterministically", () => {
    expect(
      score({ b: attempt(1000), a: attempt(1000, wrong) }).wrongCount,
    ).toBe(1);
    expect(
      score({ a: attempt(1000), b: attempt(1000, wrong) }).wrongCount,
    ).toBe(0);
  });

  it("accepts the grace boundary but not a later answer", () => {
    expect(score({ a: attempt(10_500) }).safe).toBe(true);
    expect(score({ a: attempt(10_501) }).safe).toBe(false);
    expect(score({ a: attempt(-1) }).safe).toBe(false);
  });

  it("shortens deadlines by two seconds for each incorrect guess", () => {
    const mistakes = { a: attempt(1000, wrong), b: attempt(2000, wrong) };
    expect(score({ ...mistakes, c: attempt(6500) })).toMatchObject({
      safe: true,
      wrongCount: 2,
    });
    expect(score({ ...mistakes, c: attempt(6501) })).toEqual({
      safe: false,
      wrongCount: 2,
    });
  });

  it("ignores mistakes after the personal grace deadline", () => {
    expect(score({ a: attempt(1000, wrong), b: attempt(9000, wrong) })).toEqual(
      {
        safe: false,
        wrongCount: 1,
      },
    );
  });
});

describe("round resolution", () => {
  const three = { a: { lives: 3 }, b: { lives: 3 }, c: { lives: 3 } };
  const two = { a: { lives: 3 }, b: { lives: 3 } };

  it("lets everyone find the same set without removing cards", () => {
    const result = resolve(three, {
      a: { a: attempt(2000) },
      b: { b: attempt(3000) },
      c: { c: attempt(4000) },
    });
    expect(result.players).toEqual(three);
    expect(result.lastResult.sets).toContainEqual(valid);
  });

  it("applies wrong guesses to only the submitting player", () => {
    const result = resolve(three, {
      a: { a: attempt(1000, wrong), b: attempt(9000) },
      b: { a: attempt(9000) },
      c: { a: attempt(9000) },
    });
    expect(result.players).toEqual({
      a: { lives: 2 },
      b: { lives: 3 },
      c: { lives: 3 },
    });
    expect(result.lastResult.players.a.wrongCount).toBe(1);
    expect(result.lastResult.players.b.wrongCount).toBe(0);
  });

  it("only protects the faster player in the final two", () => {
    const result = resolve(two, {
      a: { a: attempt(2101) },
      b: { a: attempt(2000) },
    });
    expect(result.players).toEqual({ a: { lives: 2 }, b: { lives: 3 } });
    expect(result.lastResult.players.a).toMatchObject({
      safe: false,
      timeMs: 2101,
      cards: valid,
    });
  });

  it.each([0, 1, 100])("protects both finalists within %i ms", (difference) => {
    expect(
      resolve(two, {
        a: { a: attempt(2000) },
        b: { a: attempt(2000 + difference) },
      }).players,
    ).toEqual(two);
  });

  it("protects the only finalist who finds a set", () => {
    expect(resolve(two, { a: { a: attempt(1000) } }).players).toEqual({
      a: { lives: 3 },
      b: { lives: 2 },
    });
  });

  it("takes a life from both finalists if neither finds a set", () => {
    expect(resolve(two).players).toEqual({ a: { lives: 2 }, b: { lives: 2 } });
  });

  it.each([2, 3, 8])(
    "voids simultaneous elimination of %i players",
    (count) => {
      const players = Object.fromEntries(
        Array.from({ length: count }, (_, i) => [String(i), { lives: 1 }]),
      );
      const result = resolve(players);
      expect(result.players).toEqual(players);
      expect(result.voided).toBe(true);
      expect(result.winner).toBeUndefined();
      expect(
        Object.values(result.lastResult.players).every((player) => player.safe),
      ).toBe(true);
    },
  );

  it.each([2, 3, 8])("determines a winner with %i living players", (count) => {
    const players = Object.fromEntries(
      Array.from({ length: count }, (_, i) => [String(i), { lives: 1 }]),
    );
    const result = resolve(players, { "0": { a: attempt(2000) } });
    expect(result.winner).toBe("0");
    expect(result.players["0"].lives).toBe(1);
    for (let i = 1; i < count; i++) {
      expect(result.players[String(i)]).toEqual({
        lives: 0,
        eliminatedRound: 7,
      });
      expect(players[String(i)]).toEqual({ lives: 1 });
    }
    expect(result.voided).toBe(false);
  });

  it("disregards eliminated players and applies final-two rules to survivors", () => {
    const players = { ...two, c: { lives: 0, eliminatedRound: 5 } };
    const result = resolve(players, {
      a: { a: attempt(2000) },
      b: { a: attempt(3000) },
      c: { a: attempt(1000) },
    });
    expect(result.players).toEqual({ ...players, b: { lives: 2 } });
    expect(result.lastResult.players.c).toBeUndefined();
    expect(players.b.lives).toBe(3);
  });
});
