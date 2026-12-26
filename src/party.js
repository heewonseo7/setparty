import { PARTY_CONFIG, scorePlayer } from "../functions/src/party";

export { PARTY_CONFIG };

export function partyCanStart(game, uid) {
  const players = Object.keys(game?.users ?? {});
  return (
    game?.status === "waiting" &&
    game.mode === "party" &&
    game.host === uid &&
    players.includes(uid) &&
    players.length >= PARTY_CONFIG.minPlayers &&
    players.length <= PARTY_CONFIG.maxPlayers
  );
}

// Reconstruct personal progress from the user's persisted attempts, including
// after a reload. Only the server's round resolution determines life loss.
export function partyProgress(party, attempts) {
  const result = scorePlayer(
    party.board,
    attempts ?? {},
    party.startsAt,
    party.endsAt,
  );
  const deadline =
    party.endsAt - result.wrongCount * PARTY_CONFIG.wrongPenaltyMs;
  return {
    ...result,
    deadline,
    acceptUntil: Math.min(party.acceptUntil, deadline + PARTY_CONFIG.graceMs),
    found: result.timeMs !== undefined,
  };
}

export function canSubmitPartyGuess(party, progress, serverNow, lives) {
  return (
    party.phase === "live" &&
    lives > 0 &&
    !progress.found &&
    Number.isFinite(serverNow) &&
    serverNow >= party.startsAt &&
    serverNow <= progress.deadline
  );
}

export function partyAdvanceAt(party) {
  return party.phase === "live"
    ? party.acceptUntil + 1
    : party.phase === "reveal"
      ? party.resolvedAt + PARTY_CONFIG.revealMs
      : null;
}

export function partyRematchId(gameId) {
  const match = /^(.*)-(\d+)$/.exec(gameId);
  const number = match ? Number(match[2]) : 0;
  const next =
    Number.isSafeInteger(number) && number < Number.MAX_SAFE_INTEGER
      ? number + 1
      : 1;
  const suffix = `-${next}`;
  return (match?.[1] ?? gameId).slice(0, 64 - suffix.length) + suffix;
}
