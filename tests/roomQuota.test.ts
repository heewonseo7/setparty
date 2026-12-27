import { describe, expect, it } from "vitest";

import { ROOM_QUOTA, nextRoomQuota } from "../functions/src/roomQuota";

describe("room creation quota", () => {
  const now = 10_000;
  const expiresAt = now + ROOM_QUOTA.windowMs;

  it("counts private and public rooms toward the same quota", () => {
    const initial = nextRoomQuota(null, "private", now)!;
    expect(initial).toEqual({ count: 1, publicCount: 0, expiresAt });
    expect(nextRoomQuota(initial, "public", now + 100)).toEqual({
      count: 2,
      publicCount: 1,
      expiresAt,
    });
    expect(initial.count).toBe(1);
  });

  it("rejects both access modes once the total is reached", () => {
    const quota = { count: ROOM_QUOTA.total, publicCount: 0, expiresAt };
    expect(nextRoomQuota(quota, "private", now)).toBeUndefined();
    expect(nextRoomQuota(quota, "public", now)).toBeUndefined();
  });

  it("still allows private rooms after the public limit", () => {
    const quota = {
      count: ROOM_QUOTA.public,
      publicCount: ROOM_QUOTA.public,
      expiresAt,
    };
    expect(nextRoomQuota(quota, "public", now)).toBeUndefined();
    expect(nextRoomQuota(quota, "private", now)?.count).toBe(
      ROOM_QUOTA.public + 1,
    );
  });

  it("resets the counters at the window boundary", () => {
    const quota = {
      count: ROOM_QUOTA.total,
      publicCount: ROOM_QUOTA.public,
      expiresAt,
    };
    expect(nextRoomQuota(quota, "public", expiresAt - 1)).toBeUndefined();
    expect(nextRoomQuota(quota, "public", expiresAt)).toEqual({
      count: 1,
      publicCount: 1,
      expiresAt: expiresAt + ROOM_QUOTA.windowMs,
    });
  });
});
