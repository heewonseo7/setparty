import { checkSet, findSet } from "./game";

export const VERSUS_CONFIG = {
  minPlayers: 2,
  maxPlayers: 8,
  deckSize: 81,
  boardSize: 12,
  startLeadMs: 3000,
} as const;

export type RacerStatus = "racing" | "finished" | "forfeited";

export interface RacerProgress {
  status: RacerStatus;
  revision: number;
  setsFound: number;
  wrongCount: number;
  remaining: number;
  finishedAt?: number;
  place?: number;
}

export interface RaceSummary {
  phase: "live" | "done";
  startsAt: number;
  players: Record<string, RacerProgress>;
  winner?: string;
  endedAt?: number;
}

export interface RaceBoard {
  cards?: string[];
  revision: number;
}

interface PrivateBoard {
  // RTDB omits empty arrays.
  deck?: string[];
  boardSize: number;
}

export interface VersusState {
  race: RaceSummary;
  boards: Record<string, RaceBoard>;
  private: Record<string, PrivateBoard>;
}

export type VersusAction =
  | { action: "guess"; cards: [string, string, string]; revision: number }
  | { action: "forfeit" };

type GuessOutcome = "correct" | "wrong" | "stale" | "not-started";
export type VersusOutcome = GuessOutcome | "inactive" | "forfeited";

function visibleSize(deck: string[], minimum: number) {
  let size = Math.min(deck.length, minimum);
  while (size < deck.length && !findSet(deck.slice(0, size), "normal")) {
    size = Math.min(deck.length, size + 3);
  }
  return size;
}

/** The same normal-mode shuffle, independently copied for every racer. */
export function createVersusState(
  deck: string[],
  users: string[],
  startsAt: number,
): VersusState {
  if (
    new Set(deck).size !== deck.length ||
    deck.some((card) => !/^[0-2]{4}$/.test(card)) ||
    !findSet(deck, "normal")
  ) {
    throw new Error("A race must start with distinct cards and a valid set.");
  }
  if (
    users.length < VERSUS_CONFIG.minPlayers ||
    users.length > VERSUS_CONFIG.maxPlayers ||
    new Set(users).size !== users.length
  ) {
    throw new Error("A race requires two to eight distinct players.");
  }
  const boardSize = visibleSize(deck, VERSUS_CONFIG.boardSize);
  return {
    race: {
      phase: "live",
      startsAt,
      players: Object.fromEntries(
        users.map((uid) => [
          uid,
          {
            status: "racing",
            revision: 0,
            setsFound: 0,
            wrongCount: 0,
            remaining: deck.length,
          },
        ]),
      ),
    },
    boards: Object.fromEntries(
      users.map((uid) => [
        uid,
        { cards: deck.slice(0, boardSize), revision: 0 },
      ]),
    ),
    private: Object.fromEntries(
      users.map((uid) => [uid, { deck: deck.slice(), boardSize }]),
    ),
  };
}

function removeSet(deck: string[], cards: string[]) {
  const remaining = deck.slice();
  const indices = cards
    .map((card) => remaining.indexOf(card))
    .sort((a, b) => a - b);
  // Preserve the original renderer's card slots when there are replacement
  // cards. Sorting by board position makes click order irrelevant.
  if (indices.every((index) => index < 12) && remaining.length >= 15) {
    const replacements = remaining.splice(12, 3);
    for (let i = 0; i < indices.length; i++)
      remaining[indices[i]] = replacements[i];
  } else {
    for (const index of indices.reverse()) remaining.splice(index, 1);
  }
  return remaining;
}

/** Validate a single action against the authoritative private board. */
export function applyVersusAction(
  state: VersusState,
  uid: string,
  action: VersusAction,
  now: number,
): { state: VersusState; outcome: VersusOutcome } {
  const player = state.race.players[uid];
  if (!player || player.status !== "racing" || state.race.phase !== "live")
    return { state, outcome: "inactive" };

  const progress = { ...player, revision: player.revision + 1 };
  const privateBoard = state.private[uid];
  const deck = privateBoard.deck ?? [];
  let nextDeck = deck;
  let boardSize = privateBoard.boardSize;
  let outcome: VersusOutcome;
  if (action.action === "forfeit") {
    progress.status = "forfeited";
    outcome = "forfeited";
  } else {
    if (now < state.race.startsAt) return { state, outcome: "not-started" };
    if (action.revision !== player.revision) return { state, outcome: "stale" };
    const board = deck.slice(0, boardSize);
    const { cards } = action;
    if (
      new Set(cards).size !== 3 ||
      !cards.every((card) => board.includes(card)) ||
      !checkSet(...cards)
    ) {
      progress.wrongCount++;
      outcome = "wrong";
    } else {
      nextDeck = removeSet(deck, cards);
      boardSize = visibleSize(
        nextDeck,
        Math.max(boardSize - 3, VERSUS_CONFIG.boardSize),
      );
      progress.setsFound++;
      progress.remaining = nextDeck.length;
      outcome = "correct";
      if (!findSet(nextDeck, "normal")) {
        progress.status = "finished";
        const finishers = Object.values(state.race.players).filter(
          (racer) => racer.status === "finished",
        );
        const finishTimes = finishers.map((racer) => racer.finishedAt ?? 0);
        progress.finishedAt = Math.max(
          now,
          state.race.startsAt,
          ...finishTimes,
        );
        progress.place = finishers.length + 1;
      }
    }
  }

  const players = { ...state.race.players, [uid]: progress };
  const race: RaceSummary = { ...state.race, players };
  if (progress.place === 1) race.winner = uid;
  if (Object.values(players).every((racer) => racer.status !== "racing")) {
    race.phase = "done";
    race.endedAt = Math.max(
      now,
      race.startsAt,
      ...Object.values(players).map((racer) => racer.finishedAt ?? 0),
    );
  }
  return {
    outcome,
    state: {
      race,
      boards: {
        ...state.boards,
        [uid]: {
          cards: nextDeck.slice(0, boardSize),
          revision: progress.revision,
        },
      },
      private: {
        ...state.private,
        [uid]: { deck: nextDeck, boardSize },
      },
    },
  };
}
