import { checkSet, generateDeck } from "./game";

export const PARTY_CONFIG = {
  minPlayers: 2,
  maxPlayers: 8,
  initialLives: 3,
  boardSize: 12,
  wrongPenaltyMs: 2000,
  graceMs: 500,
  tieWindowMs: 100,
  revealMs: 3000,
  roundLeadMs: 700,
  maxBoardAttempts: 1000,
  speedMultipliers: { normal: 1, chill: 2 },
  bands: [
    { throughRound: 2, seconds: 10, minSets: 4, maxSets: Infinity },
    { throughRound: 3, seconds: 9, minSets: 4, maxSets: Infinity },
    { throughRound: 4, seconds: 9, minSets: 2, maxSets: 3 },
    { throughRound: 6, seconds: 8, minSets: 2, maxSets: 3 },
    { throughRound: 7, seconds: 7, minSets: 2, maxSets: 3 },
    { throughRound: 8, seconds: 7, minSets: 1, maxSets: 1 },
    { throughRound: 10, seconds: 6, minSets: 1, maxSets: 1 },
    { throughRound: Infinity, seconds: 5, minSets: 1, maxSets: 1 },
  ],
} as const;

export type PartySpeed = keyof typeof PARTY_CONFIG.speedMultipliers;
export type CardTriple = [string, string, string];

export interface PartyAttempt {
  c1: string;
  c2: string;
  c3: string;
  time: number;
}

export type PartyAttempts = Readonly<Record<string, PartyAttempt>>;

export interface PartyPlayer {
  lives: number;
  eliminatedRound?: number;
}

export interface PartyPlayerResult {
  safe: boolean;
  timeMs?: number;
  cards?: CardTriple;
  wrongCount: number;
}

export interface PartyRound {
  round: number;
  board: readonly string[];
  startsAt: number;
  endsAt: number;
  players: Readonly<Record<string, PartyPlayer>>;
  answers: Readonly<Record<string, PartyAttempts>>;
}

export interface PartyRoundResolution {
  players: Record<string, PartyPlayer>;
  lastResult: {
    sets: CardTriple[];
    players: Record<string, PartyPlayerResult>;
  };
  voided: boolean;
  winner?: string;
}

const CARD_ID = /^[0-2]{4}$/;

export function roundConfig(round: number, speed: PartySpeed = "normal") {
  if (!Number.isSafeInteger(round) || round < 1)
    throw new RangeError("Round must be a positive integer");
  if (speed !== "normal" && speed !== "chill")
    throw new RangeError("Unknown party speed");

  const band = PARTY_CONFIG.bands.find((band) => round <= band.throughRound)!;
  return {
    durationMs: band.seconds * 1000 * PARTY_CONFIG.speedMultipliers[speed],
    minSets: band.minSets,
    maxSets: band.maxSets,
  };
}

function assertBoard(board: readonly string[]) {
  if (
    new Set(board).size !== board.length ||
    board.some((card) => !CARD_ID.test(card))
  )
    throw new Error("Board must contain distinct, valid cards");
}

function* triples(board: readonly string[]): Generator<CardTriple> {
  for (let i = 0; i < board.length; i++) {
    for (let j = i + 1; j < board.length; j++) {
      for (let k = j + 1; k < board.length; k++) {
        yield [board[i], board[j], board[k]];
      }
    }
  }
}

export function listSets(board: readonly string[]): CardTriple[] {
  assertBoard(board);
  return Array.from(triples(board)).filter((cards) => checkSet(...cards));
}

export function countSets(board: readonly string[]): number {
  return listSets(board).length;
}

export function makeBoard(
  round: number,
  speed: PartySpeed,
  random: () => number,
): string[] {
  const { minSets, maxSets } = roundConfig(round, speed);
  for (let i = 0; i < PARTY_CONFIG.maxBoardAttempts; i++) {
    const board = generateDeck(random).slice(0, PARTY_CONFIG.boardSize);
    const count = countSets(board);
    if (count >= minSets && count <= maxSets) return board;
  }
  throw new Error(
    "Could not generate a board in the requested difficulty band",
  );
}

/** Descriptive features for future difficulty calibration, not a difficulty score. */
export function difficultyFeatures(board: readonly string[]) {
  assertBoard(board);
  // Index k - 1 counts sets that differ in exactly k attributes.
  const setsByDifferingAttributes = [0, 0, 0, 0];
  const attributeCounts = Array.from({ length: 4 }, () => [0, 0, 0]);
  const memberships = new Map<string, number>();
  let nearMissCount = 0;

  for (const card of board)
    for (let i = 0; i < 4; i++) attributeCounts[i][Number(card[i])]++;

  for (const [a, b, c] of triples(board)) {
    if (checkSet(a, b, c)) {
      let differing = 0;
      for (let i = 0; i < 4; i++) if (a[i] !== b[i]) differing++;
      setsByDifferingAttributes[differing - 1]++;
      for (const card of [a, b, c])
        memberships.set(card, (memberships.get(card) ?? 0) + 1);
    } else {
      let invalid = 0;
      for (let i = 0; i < 4; i++) {
        if ((Number(a[i]) + Number(b[i]) + Number(c[i])) % 3 !== 0) invalid++;
      }
      if (invalid === 1) nearMissCount++;
    }
  }

  const minIndex = setsByDifferingAttributes.findIndex((count) => count > 0);
  return {
    setCount: setsByDifferingAttributes.reduce((sum, count) => sum + count, 0),
    setsByDifferingAttributes,
    minDifferingAttributes: minIndex === -1 ? null : minIndex + 1,
    attributeCounts,
    nearMissCount,
    overlappingCards: Array.from(memberships.values()).filter((n) => n > 1)
      .length,
  };
}

/** Score attempts against a deadline that only this player's mistakes shorten. */
export function scorePlayer(
  board: readonly string[],
  attempts: PartyAttempts,
  startsAt: number,
  endsAt: number,
): PartyPlayerResult {
  const available = new Set(board);
  const ordered = Object.entries(attempts)
    .filter(([, attempt]) => Number.isSafeInteger(attempt.time))
    .sort(
      ([idA, a], [idB, b]) =>
        a.time - b.time || (idA < idB ? -1 : idA > idB ? 1 : 0),
    );
  let deadline = endsAt;
  let wrongCount = 0;

  for (const [, { c1, c2, c3, time }] of ordered) {
    if (time < startsAt) continue;
    if (time > deadline + PARTY_CONFIG.graceMs) break;

    const cards: CardTriple = [c1, c2, c3];
    if (
      new Set(cards).size === 3 &&
      cards.every((card) => CARD_ID.test(card) && available.has(card)) &&
      checkSet(...cards)
    ) {
      return { safe: true, timeMs: time - startsAt, cards, wrongCount };
    }

    wrongCount++;
    deadline -= PARTY_CONFIG.wrongPenaltyMs;
  }

  return { safe: false, wrongCount };
}

export function resolveRound({
  round,
  board,
  startsAt,
  endsAt,
  players,
  answers,
}: PartyRound): PartyRoundResolution {
  const living = Object.keys(players).filter((uid) => players[uid].lives > 0);
  if (living.length < PARTY_CONFIG.minPlayers)
    throw new Error(
      "Cannot resolve a round with fewer than two living players",
    );

  const results = Object.fromEntries(
    living.map((uid) => [
      uid,
      scorePlayer(board, answers[uid] ?? {}, startsAt, endsAt),
    ]),
  );

  if (living.length === 2) {
    const [a, b] = living.map((uid) => results[uid]);
    if (a.timeMs !== undefined && b.timeMs !== undefined) {
      const difference = a.timeMs - b.timeMs;
      if (Math.abs(difference) > PARTY_CONFIG.tieWindowMs)
        (difference > 0 ? a : b).safe = false;
    }
  }

  // A round cannot end with no living players.
  const voided = living.every(
    (uid) => players[uid].lives === 1 && !results[uid].safe,
  );
  if (voided) {
    for (const uid of living) results[uid].safe = true;
  }

  const nextPlayers = Object.fromEntries(
    Object.entries(players).map(([uid, player]) => {
      if (player.lives === 0 || results[uid].safe) return [uid, { ...player }];

      const lives = player.lives - 1;
      return [
        uid,
        {
          ...player,
          lives,
          ...(lives === 0 ? { eliminatedRound: round } : {}),
        },
      ];
    }),
  );

  const survivors = living.filter((uid) => nextPlayers[uid].lives > 0);
  return {
    players: nextPlayers,
    lastResult: { sets: listSets(board), players: results },
    voided,
    ...(survivors.length === 1 ? { winner: survivors[0] } : {}),
  };
}
