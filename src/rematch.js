export function rematchId(gameId) {
  const match = /^(.*)-(\d+)$/.exec(gameId);
  const number = match ? Number(match[2]) : 0;
  const next =
    Number.isSafeInteger(number) && number < Number.MAX_SAFE_INTEGER
      ? number + 1
      : 1;
  const suffix = `-${next}`;
  return (match?.[1] ?? gameId).slice(0, 64 - suffix.length) + suffix;
}
