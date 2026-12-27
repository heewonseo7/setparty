import { VERSUS_CONFIG } from "../functions/src/versus";

export { VERSUS_CONFIG };

export function versusCanStart(game, uid) {
  const users = Object.keys(game?.users ?? {});
  return (
    game?.mode === "versus" &&
    game.status === "waiting" &&
    game.host === uid &&
    users.includes(uid) &&
    users.length >= VERSUS_CONFIG.minPlayers &&
    users.length <= VERSUS_CONFIG.maxPlayers
  );
}

export function progressPercent(player) {
  if (player.status === "finished") return 100;
  return Math.max(
    0,
    Math.min(100, (1 - player.remaining / VERSUS_CONFIG.deckSize) * 100),
  );
}

export function raceStandings(players) {
  const statusOrder = { finished: 0, racing: 1, forfeited: 2 };
  return Object.entries(players).sort(([a, first], [b, second]) => {
    return (
      statusOrder[first.status] - statusOrder[second.status] ||
      (first.status === "finished"
        ? first.place - second.place
        : second.setsFound - first.setsFound) ||
      a.localeCompare(b)
    );
  });
}

export function canPlayVersus(race, player, board, now) {
  return (
    race.phase === "live" &&
    player?.status === "racing" &&
    board?.revision === player.revision &&
    Number.isFinite(now) &&
    now >= race.startsAt
  );
}

// A matching public/private revision is already a server acknowledgement.
// The callable response may arrive later than the database subscription.
export function isSubmissionPending(submittedRevision, ready, revision) {
  return (
    submittedRevision !== null && (!ready || revision <= submittedRevision)
  );
}
