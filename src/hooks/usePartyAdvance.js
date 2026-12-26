import { useEffect } from "react";

import { advanceParty } from "../firebase";
import { partyAdvanceAt } from "../party";

// Send an early request after our successful write and retry at the shared
// phase deadline. Transactions on the server make competing calls harmless.
function usePartyAdvance(
  gameId,
  party,
  offset,
  participant,
  earlyReady,
  roomDone,
) {
  const round = party.round;
  const phase = party.phase;
  const advanceAt = partyAdvanceAt(party);

  useEffect(() => {
    if (!participant || offset === null || (phase === "done" && roomDone))
      return;

    let cancelled = false;
    let inFlight = false;
    let deadlineTimer;
    let earlyTimer;
    const requestPhase = phase === "done" ? "live" : phase;
    const due = advanceAt ?? Date.now() + offset;

    function scheduleDeadline(delay) {
      if (!cancelled) {
        window.clearTimeout(deadlineTimer);
        deadlineTimer = window.setTimeout(() => request(true), delay);
      }
    }

    async function request(atDeadline) {
      if (cancelled) return;
      if (inFlight) {
        if (atDeadline) scheduleDeadline(200);
        return;
      }
      inFlight = true;
      try {
        const { data } = await advanceParty({
          gameId,
          round,
          phase: requestPhase,
        });
        if (
          !cancelled &&
          atDeadline &&
          data.phase === requestPhase &&
          data.round === round
        )
          scheduleDeadline(500);
        if (!cancelled && phase === "done") scheduleDeadline(1000);
      } catch {
        // A disconnected or throttled callable can be retried; answers never
        // depend on the callable completing.
        if (atDeadline) scheduleDeadline(1000);
      } finally {
        inFlight = false;
      }
    }

    scheduleDeadline(Math.max(0, due - (Date.now() + offset)) + 25);
    if (phase === "live" && earlyReady)
      earlyTimer = window.setTimeout(() => request(false), 75);

    return () => {
      cancelled = true;
      window.clearTimeout(deadlineTimer);
      window.clearTimeout(earlyTimer);
    };
  }, [
    gameId,
    round,
    phase,
    advanceAt,
    offset,
    participant,
    earlyReady,
    roomDone,
  ]);
}

export default usePartyAdvance;
