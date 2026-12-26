import { describe, expect, it } from "vitest";

import {
  PARTY_CONFIG,
  canSubmitPartyGuess,
  partyAdvanceAt,
  partyCanStart,
  partyProgress,
  partyRematchId,
} from "../src/party";

const party = {
  phase: "live",
  board: ["0000", "0001", "0002", "0010", "0011", "0012"],
  startsAt: 1000,
  endsAt: 11000,
  acceptUntil: 11500,
};
const wrong = { c1: "0000", c2: "0001", c3: "0010", time: 2000 };
const correct = { c1: "0000", c2: "0001", c3: "0002", time: 9400 };

describe("party client", () => {
  it("allows only the waiting host with two to eight players to start", () => {
    const room = (count) => ({
      status: "waiting",
      mode: "party",
      host: "host",
      users: Object.fromEntries(
        Array.from({ length: count }, (_, i) => [i ? String(i) : "host", i]),
      ),
    });
    expect(partyCanStart(room(1), "host")).toBe(false);
    expect(partyCanStart(room(2), "host")).toBe(true);
    expect(partyCanStart(room(8), "host")).toBe(true);
    expect(partyCanStart(room(9), "host")).toBe(false);
    expect(partyCanStart(room(2), "1")).toBe(false);
    expect(partyCanStart({ ...room(2), status: "ingame" }, "host")).toBe(false);
    expect(partyCanStart({ ...room(2), host: "other" }, "other")).toBe(false);
  });

  it("restores the personal penalty and accepted answer from saved attempts", () => {
    const progress = partyProgress(party, { wrong });
    expect(progress).toMatchObject({
      found: false,
      wrongCount: 1,
      deadline: 9000,
      acceptUntil: 9500,
    });
    expect(partyProgress(party, {})).toMatchObject({ deadline: 11000 });
    expect(partyProgress(party, { correct, wrong })).toMatchObject({
      found: true,
      wrongCount: 1,
      timeMs: 8400,
    });
    expect(
      partyProgress(party, { wrong, correct: { ...correct, time: 9501 } })
        .found,
    ).toBe(false);
  });

  it("blocks new guesses during lead time, grace, reveal, and disconnection", () => {
    const progress = partyProgress(party, { wrong });
    expect(canSubmitPartyGuess(party, progress, 999, 3)).toBe(false);
    expect(canSubmitPartyGuess(party, progress, 1000, 3)).toBe(true);
    expect(canSubmitPartyGuess(party, progress, 9000, 3)).toBe(true);
    expect(canSubmitPartyGuess(party, progress, 9001, 3)).toBe(false);
    expect(canSubmitPartyGuess(party, progress, null, 3)).toBe(false);
    expect(canSubmitPartyGuess(party, progress, 2000, 0)).toBe(false);
    expect(
      canSubmitPartyGuess(party, { ...progress, found: true }, 2000, 3),
    ).toBe(false);
    expect(
      canSubmitPartyGuess({ ...party, phase: "reveal" }, progress, 2000, 3),
    ).toBe(false);
  });

  it("uses the shared phase deadlines, not an individual timer", () => {
    expect(partyAdvanceAt(party)).toBe(11501);
    expect(
      partyAdvanceAt({ ...party, phase: "reveal", resolvedAt: 12000 }),
    ).toBe(12000 + PARTY_CONFIG.revealMs);
    expect(partyAdvanceAt({ ...party, phase: "done" })).toBeNull();
  });

  it("derives the same bounded rematch ID for every participant", () => {
    expect(partyRematchId("friendly-room")).toBe("friendly-room-1");
    expect(partyRematchId("friendly-room-1")).toBe("friendly-room-2");
    expect(partyRematchId("a".repeat(64))).toHaveLength(64);
  });
});
