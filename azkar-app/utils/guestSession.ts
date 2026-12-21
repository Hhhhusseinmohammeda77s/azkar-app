// Guest Skip (approved by Hussein 2026-12-21) with three conditions:
// 1. signOut with scope 'local' only — other devices stay signed in.
// 2. No account-linked sync while in guest mode.
// 3. Signing in again with the same account restores cloud data normally
//    (skipped flag cleared, owner re-activated, merge-sync queued).

export interface SyncGateState {
  skipped: boolean;
  userId: string | null;
  activeSyncUserId: string | null;
}

/** Single gate every sync path must pass: guest mode never syncs. */
export const shouldSync = ({ skipped, userId, activeSyncUserId }: SyncGateState): boolean =>
  !skipped && !!userId && activeSyncUserId === userId;

export interface GuestSkipDeps {
  /** Must be supabase.auth.signOut bound so scope can be asserted. */
  signOut: (options: { scope: 'local' }) => Promise<{ error: unknown }>;
  /** Cancel pending sync timers and invalidate in-flight sync generations. */
  cancelSync: () => void;
  /** Switch local data ownership to guest (null) and rehydrate stores. */
  activateGuestOwner: () => void;
  /** Persist skipped=true and clear user/session in the auth store. */
  applyGuestState: () => void;
  logError?: (error: unknown) => void;
}

/**
 * Enter guest mode. Local state is cleared first so no sync can run for
 * the previous account even if the local sign-out request fails; the
 * sign-out itself is local-scope, so sessions on other devices survive.
 */
export const performGuestSkip = async (deps: GuestSkipDeps): Promise<void> => {
  deps.cancelSync();
  deps.activateGuestOwner();
  deps.applyGuestState();
  try {
    const { error } = await deps.signOut({ scope: 'local' });
    if (error) deps.logError?.(error);
  } catch (error) {
    deps.logError?.(error);
  }
};

export interface SignInRestoreDeps {
  /** Merge guest-period progress into the account bucket (once per epoch). */
  mergeGuestProgress?: (userId: string) => void;
  clearSkipped: () => void;
  activateOwner: (userId: string) => void;
  queueMergeSync: (userId: string) => void;
}

/**
 * Re-login after guest mode: merge guest progress into the account bucket
 * first, then clear skipped, restore owner, and queue the cloud merge-sync
 * so the inherited streak reaches the cloud too.
 */
export const performSignInRestore = (userId: string, deps: SignInRestoreDeps): void => {
  deps.mergeGuestProgress?.(userId);
  deps.clearSkipped();
  deps.activateOwner(userId);
  deps.queueMergeSync(userId);
};

/**
 * Auth-event routing while guest mode is on. A leftover/failed-local-signout
 * session can still emit INITIAL_SESSION or TOKEN_REFRESHED; those must not
 * resurrect the previous account. Only a genuine new SIGNED_IN restores.
 */
export const authEventAction = (
  skipped: boolean,
  event: string,
  hasSession: boolean,
): 'suppress-guest' | 'restore' | 'normal' => {
  if (skipped && hasSession && event !== 'SIGNED_IN') return 'suppress-guest';
  if (event === 'SIGNED_IN' && hasSession) return 'restore';
  return 'normal';
};
