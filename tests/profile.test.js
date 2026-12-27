import { describe, expect, it, vi } from "vitest";

import { authUserSnapshot, ensureProfile } from "../src/profile";

function snapshot(value) {
  return {
    val: () => value,
    child: (key) => ({ exists: () => value?.[key] != null }),
  };
}

const defaults = { name: "Anonymous Fox", color: "blue" };

function refWith(existing, concurrent = existing) {
  return {
    get: vi.fn(async () => snapshot(existing)),
    transaction: vi.fn(async (update) => ({
      snapshot: snapshot(update(concurrent) ?? concurrent),
    })),
  };
}

describe("profile initialization", () => {
  it("uses public auth properties for both linking and signing in", () => {
    const user = Object.create({
      uid: "google-user",
      isAnonymous: false,
      email: "player@example.com",
      metadata: { creationTime: "Sat, 26 Dec 2026 00:00:00 GMT" },
    });
    expect(authUserSnapshot(user)).toEqual({
      uid: "google-user",
      isAnonymous: false,
      email: "player@example.com",
      metadata: { creationTime: "Sat, 26 Dec 2026 00:00:00 GMT" },
    });
  });

  it("keeps an existing account or linked guest profile unchanged", async () => {
    const existing = { name: "My username", color: "green" };
    const ref = refWith(existing);
    const create = vi.fn(() => defaults);
    expect((await ensureProfile(ref, create)).val()).toEqual(existing);
    expect(create).not.toHaveBeenCalled();
    expect(ref.transaction).not.toHaveBeenCalled();
  });

  it("creates a single confirmed profile for a new Google account", async () => {
    const ref = refWith(null);
    const create = vi.fn(() => defaults);
    expect((await ensureProfile(ref, create)).val()).toEqual(defaults);
    expect(create).toHaveBeenCalledTimes(1);
    expect(ref.transaction).toHaveBeenCalledWith(
      expect.any(Function),
      undefined,
      false,
    );
  });

  it("never replaces a profile created concurrently in another tab", async () => {
    const existing = { name: "Other tab", color: "red" };
    const ref = refWith(null, existing);
    expect((await ensureProfile(ref, () => defaults)).val()).toEqual(existing);
  });

  it("preserves existing fields when repairing an incomplete profile", async () => {
    const ref = refWith({ name: "Keep this", connections: { tab: "/" } });
    expect((await ensureProfile(ref, () => defaults)).val()).toEqual({
      name: "Keep this",
      color: "blue",
      connections: { tab: "/" },
    });
  });

  it("surfaces a rejected write instead of endlessly regenerating names", async () => {
    const ref = refWith(null);
    ref.transaction.mockRejectedValue(new Error("permission_denied"));
    const create = vi.fn(() => defaults);
    await expect(ensureProfile(ref, create)).rejects.toThrow(
      "permission_denied",
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(ref.transaction).toHaveBeenCalledTimes(1);
  });
});
