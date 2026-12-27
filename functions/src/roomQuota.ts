export const ROOM_QUOTA = {
  windowMs: 60 * 60 * 1000,
  total: 24,
  public: 8,
} as const;

type RoomQuota = { count: number; publicCount: number; expiresAt: number };

export function nextRoomQuota(
  current: RoomQuota | null,
  access: "public" | "private",
  now: number,
): RoomQuota | undefined {
  const quota =
    current && current.expiresAt > now
      ? current
      : { count: 0, publicCount: 0, expiresAt: now + ROOM_QUOTA.windowMs };
  if (
    quota.count >= ROOM_QUOTA.total ||
    (access === "public" && quota.publicCount >= ROOM_QUOTA.public)
  ) {
    return;
  }
  return {
    ...quota,
    count: quota.count + 1,
    publicCount: quota.publicCount + (access === "public" ? 1 : 0),
  };
}
