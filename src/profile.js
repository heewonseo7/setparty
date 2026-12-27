// Capture public Auth fields instead of spreading Firebase's internal objects.
export function authUserSnapshot(user) {
  return {
    uid: user.uid,
    isAnonymous: user.isAnonymous,
    email: user.email,
    metadata: { creationTime: user.metadata.creationTime },
  };
}

// Initialize once, without emitting speculative profile data. A competing
// browser may have already created the profile by the time we commit.
export async function ensureProfile(ref, createDefaults) {
  const snapshot = await ref.get();
  if (snapshot.child("name").exists() && snapshot.child("color").exists())
    return snapshot;

  const defaults = createDefaults();
  const result = await ref.transaction(
    (current) => {
      if (current?.name && current?.color) return;
      return {
        ...current,
        name: current?.name || defaults.name,
        color: current?.color || defaults.color,
      };
    },
    undefined,
    false,
  );
  if (
    !result.snapshot.child("name").exists() ||
    !result.snapshot.child("color").exists()
  )
    throw new Error("Profile initialization did not complete.");
  return result.snapshot;
}
