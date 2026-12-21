import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { AppState } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { supabase, supabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from '@/utils/supabase';
import { cloudRowToProgress, mergeStreakProgress, totalWithGuestCloudDelta } from '@/utils/streakMerge';
import { AUTH_REDIRECT_URL, arabicAuthErrorMessage, completeAuthRedirect, isGoogleProviderEnabled } from '@/utils/authCallback';
import { getTodayString, useStreakStore } from './useStreakStore';
import { useTasbeehStore } from './useTasbeehStore';
import { useCustomZekrStore } from './useCustomZekrStore';
import { usePreferenceStore } from './usePreferenceStore';
import { useCustomGroupsStore } from './useCustomGroupsStore';
import { useReaderStore } from './useReaderStore';
import { getLocalDataOwner, setLocalDataOwner } from '@/utils/localOwnerStorage';
import {
  clearGuestMergeCloudDelta,
  ensureGuestEpoch,
  hasGuestMergeJournal,
  markGuestMergeCloudDeltaSyncing,
  mergeGuestProgressForSignIn,
  readGuestMergeCloudDelta,
  recoverGuestProgressMerge,
} from '@/utils/guestProgressMergeStorage';
import { authEventAction, performGuestSkip, performSignInRestore, shouldSync } from '@/utils/guestSession';
import type { User, Session, AuthError } from '@supabase/supabase-js';

// يكمل جلسة مصادقة المتصفح عند عودة التطبيق من رابط خارجي (لا يفعل شيئاً
// على أندرويد إن لم تكن هناك جلسة معلّقة).
WebBrowser.maybeCompleteAuthSession();

const authStorage = createMMKV({ id: 'auth-storage' });

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  skipped: boolean;
  initialized: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline';
  syncError: string | null;
  // فشل/حظر دمج تقدم الضيف يُعلَن للمستخدم ولا يبقى صامتاً.
  guestMergeError: string | null;
  initialize: () => Promise<void>;
  signUp: (email: string, password: string, username: string) => Promise<{ error: AuthError | null }>;
  signIn: (emailOrUsername: string, password: string) => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null; cancelled?: boolean }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  skip: () => Promise<void>;
  resetSkip: () => void;
  retrySync: () => Promise<void>;
}

let activeSyncUserId: string | null = null;
let syncGeneration = 0;
let syncTimeout: ReturnType<typeof setTimeout> | null = null;
let syncQueue: Promise<void> = Promise.resolve();
let hydratingCloud = false;

const hydrateCloudSnapshot = (data: Parameters<ReturnType<typeof useStreakStore.getState>['hydrateFromCloud']>[0]) => {
  hydratingCloud = true;
  try {
    useStreakStore.getState().hydrateFromCloud(data);
  } finally {
    hydratingCloud = false;
  }
};

const activateLocalOwner = (userId: string | null, forceHydrate = false) => {
  const changed = setLocalDataOwner(userId);
  if (!changed && !forceHydrate) return;
  syncGeneration++;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = null;
  usePreferenceStore.getState().hydrateForOwner();
  useCustomZekrStore.getState().hydrateForOwner();
  useTasbeehStore.getState().hydrateForOwner();
  useStreakStore.getState().hydrateForOwner();
  useCustomGroupsStore.getState().hydrateForOwner();
  useReaderStore.getState().hydrateForOwner();
};

/**
 * دمج فترة الضيف في دلو الحساب قبل تفعيله ومزامنته. الفشل لا يمحو
 * شيئاً: دلو الضيف يبقى والسجل يجعل المحاولة التالية تكمل بلا ازدواج.
 * يعيد true إن تغيّر دلو الحساب ويحتاج إعادة تهيئة قسرية.
 */
const GUEST_MERGE_FAILED_MESSAGE =
  'تعذّر دمج تقدم فترة الضيف في حسابك حتى الآن. تقدمك محفوظ على هذا الجهاز ولم يُحذف؛ سجّل الدخول بالحساب نفسه مرة أخرى لإكمال الدمج.';

const attemptGuestProgressMerge = (userId: string): boolean => {
  try {
    const result = mergeGuestProgressForSignIn(userId);
    if (result.status === 'blocked-other-account') {
      useAuthStore.setState({ guestMergeError: GUEST_MERGE_FAILED_MESSAGE });
      return false;
    }
    useAuthStore.setState({ guestMergeError: null });
    return result.status === 'merged' || result.status === 'recovered';
  } catch (error) {
    console.error('Guest progress merge failed; guest bucket retained:', error);
    useAuthStore.setState({ guestMergeError: GUEST_MERGE_FAILED_MESSAGE });
    // A partial merge may already have written account keys: force a
    // re-hydrate so stale in-memory state cannot write over them.
    return true;
  }
};

const isCurrentSync = (userId: string, generation: number) =>
  activeSyncUserId === userId && syncGeneration === generation;

// 49-3: دمج قبل كل upsert بلا استثناء — المسار الروتيني كان يكتب لقطة
// الجهاز المحلية عمياء فوق صف السحابة فيمحو تقدّم جهاز آخر. القراءة
// السحابية الآن جزء من كل مزامنة؛ فشلها يعني لا كتابة (offline) لا كتابة عمياء.
// القيد المتبقي المعلن: سباق كتابتين متزامنتين فعلًا يحتاج كتابة ذرّية/
// إصدارًا في السحابة (قرار/لوحة) — الدمج هنا يغلق مسار الكتابة العمياء فقط.
const uploadSnapshot = async (userId: string) => {
  const generation = syncGeneration;
  if (!isCurrentSync(userId, generation)) return;
  useAuthStore.setState({ syncStatus: 'syncing', syncError: null });

  try {
    const localState = useStreakStore.getState();
    const { data, error: readError } = await supabase
      .from('user_progress')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (readError) throw readError;
    if (!isCurrentSync(userId, generation)) return;

    const local = {
      totalAthkarCount: localState.totalAthkarCount,
      currentStreak: localState.currentStreak,
      longestStreak: localState.longestStreak,
      lastCompletedDate: localState.lastCompletedDate,
      completionHistory: localState.completionHistory,
      graceUsedDates: localState.graceUsedDates,
    };
    const cloud = cloudRowToProgress(data);
    // تاريخ واحد للدمجين: السلسلة تُعاد حسابها من التاريخ المدمج
    // والسماح حتى لا تنقص ١ عند اكتمال يوم مقسوم بين جهازين.
    const today = getTodayString();
    let snapshot = cloud ? mergeStreakProgress(local, cloud, today) : local;

    // النشاط الذي حدث أثناء القراءة لا يُستبدل بلقطة أقدم، ويُدمج
    // بنفس القواعد (OR لكل ورد، والأكبر عند تساوي آخر يوم مكتمل).
    const latestState = useStreakStore.getState();
    snapshot = mergeStreakProgress(snapshot, {
      totalAthkarCount: latestState.totalAthkarCount,
      currentStreak: latestState.currentStreak,
      longestStreak: latestState.longestStreak,
      lastCompletedDate: latestState.lastCompletedDate,
      completionHistory: latestState.completionHistory,
      graceUsedDates: latestState.graceUsedDates,
    }, today);

    // Guest taps merged locally ride on top of a cloud total that advanced
    // on another device during the guest period; the pending delta clears
    // only after a successful upsert that already contains it locally.
    const pendingGuestDelta = readGuestMergeCloudDelta(userId);
    const guestDeltaValid = pendingGuestDelta !== null
      && pendingGuestDelta.receiptIds.every((id) => latestState.guestMergeReceipts.includes(id));
    if (pendingGuestDelta && !guestDeltaValid) clearGuestMergeCloudDelta(userId);
    snapshot = {
      ...snapshot,
      totalAthkarCount: totalWithGuestCloudDelta({
        localTotal: latestState.totalAthkarCount,
        cloudTotal: cloud ? cloud.totalAthkarCount : null,
        snapshotTotal: snapshot.totalAthkarCount,
        pendingDelta: guestDeltaValid ? pendingGuestDelta.delta : 0,
        syncingSnapshotTotal: guestDeltaValid ? pendingGuestDelta.syncingSnapshotTotal : undefined,
        baselineTotal: guestDeltaValid ? pendingGuestDelta.baselineTotal : undefined,
        syncingCloudTotal: guestDeltaValid ? pendingGuestDelta.syncingCloudTotal : undefined,
        syncingDelta: guestDeltaValid ? pendingGuestDelta.syncingDelta : undefined,
        landedDelta: guestDeltaValid ? pendingGuestDelta.landedDelta : undefined,
      }),
    };

    if (isCurrentSync(userId, generation)) {
      if (guestDeltaValid) {
        const landedProof = pendingGuestDelta.syncingSnapshotTotal !== undefined
          && cloud !== null && cloud.totalAthkarCount >= pendingGuestDelta.syncingSnapshotTotal
          ? Math.min(pendingGuestDelta.delta, pendingGuestDelta.syncingDelta ?? pendingGuestDelta.delta)
          : (pendingGuestDelta.landedDelta ?? 0);
        markGuestMergeCloudDeltaSyncing(
          userId, snapshot.totalAthkarCount, cloud ? cloud.totalAthkarCount : null,
          pendingGuestDelta.delta, landedProof,
        );
      }
      hydrateCloudSnapshot(snapshot);
      const { error } = await supabase.from('user_progress').upsert({
        id: userId,
        total_athkar_count: snapshot.totalAthkarCount,
        current_streak: snapshot.currentStreak,
        longest_streak: snapshot.longestStreak,
        completion_history: snapshot.completionHistory,
        grace_used_dates: snapshot.graceUsedDates,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      // While a merge journal is still pending, keep the delta: recovery
      // would otherwise re-record it after this clear and double-count.
      // The syncing marker protects the next sync; it clears once the
      // journal has finished.
      if (guestDeltaValid && !hasGuestMergeJournal()) clearGuestMergeCloudDelta(userId);
    }

    if (isCurrentSync(userId, generation)) {
      useAuthStore.setState({ syncStatus: 'synced', syncError: null });
    }
  } catch (error) {
    if (isCurrentSync(userId, generation)) {
      useAuthStore.setState({
        syncStatus: 'offline',
        syncError: 'تعذرت المزامنة السحابية. بياناتك محفوظة على هذا الجهاز.',
      });
    }
    console.error('Failed to sync progress:', error);
  }
};

const queueSync = (userId: string): Promise<boolean> => {
  // Central guest gate: no caller can sync the previous account in guest mode.
  if (useAuthStore.getState().skipped) return Promise.resolve(false);
  const generation = syncGeneration;
  syncQueue = syncQueue.then(async () => {
    if (!isCurrentSync(userId, generation)) return;
    if (syncTimeout) clearTimeout(syncTimeout);
    syncTimeout = null;
    await uploadSnapshot(userId);
    // لا تسمح لردّ قديم بالعودة بعد تغيير الحساب.
    if (!isCurrentSync(userId, syncGeneration)) return;
  });
  return syncQueue.then(() =>
    isCurrentSync(userId, generation) && useAuthStore.getState().syncStatus === 'synced'
  );
};

const scheduleSync = () => {
  const userId = activeSyncUserId;
  if (hydratingCloud) return;
  if (!userId || !shouldSync({ skipped: useAuthStore.getState().skipped, userId, activeSyncUserId })) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    syncTimeout = null;
    void queueSync(userId);
  }, 1000);
};

const networkError = (error: unknown): AuthError => {
  const status = typeof error === 'object' && error !== null && 'status' in error
    ? error.status
    : undefined;
  if (typeof status === 'number' && status !== 0) {
    return {
      name: 'AuthApiError',
      message: arabicAuthErrorMessage(error),
      status,
    } as AuthError;
  }
  return {
    name: 'AuthRetryableFetchError',
    message: arabicAuthErrorMessage(error),
    status: 0,
  } as AuthError;
};

// 43-3: بناء غير مُعدّ — رسالة إعداد واضحة بدل خطأ شبكة على مضيف وهمي.
const notConfiguredError = (): AuthError => ({
  name: 'AuthApiError',
  message: SUPABASE_NOT_CONFIGURED_MESSAGE,
  status: 0,
  code: 'supabase_not_configured',
} as AuthError);

const signOutSyncError = (): AuthError => ({
  name: 'AuthApiError',
  message: 'تعذر رفع بياناتك إلى السحابة، لذلك لم يتم تسجيل الخروج. بياناتك محفوظة على هذا الجهاز؛ تحقق من الاتصال وحاول مرة أخرى.',
  status: 0,
} as AuthError);

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  loading: true,
  skipped: authStorage.getBoolean('skipped') ?? false,
  initialized: false,
  syncStatus: 'idle',
  syncError: null,
  guestMergeError: null,

  initialize: async () => {
    if (get().initialized) return;
    // Finish any interrupted guest merge and clear consumed-epoch leftovers
    // before guest or account use resumes.
    let mergeChangedAccount = false;
    if (!get().skipped) {
      // While guest mode is on, a journaled merge stays pending so the
      // guest's visible progress is not pulled into an account they have
      // not signed into yet; it completes (with delta) at sign-in.
      try {
        const recovered = recoverGuestProgressMerge();
        mergeChangedAccount = recovered?.status === 'recovered' || recovered?.status === 'merged';
        if (recovered?.status === 'blocked-other-account') {
          set({ guestMergeError: GUEST_MERGE_FAILED_MESSAGE });
        }
      } catch (error) {
        console.error('Guest progress merge recovery failed; guest bucket retained:', error);
        set({ guestMergeError: GUEST_MERGE_FAILED_MESSAGE });
        mergeChangedAccount = true;
      }
    }
    try {
      const { data: { session: storedSession }, error } = await supabase.auth.getSession();
      if (error) throw error;
      // Guest mode with a leftover stored session (pre-fix state): the
      // guest choice wins — local-scope sign-out, no account sync.
      let session = storedSession;
      if (get().skipped && session) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        session = null;
      }
      activeSyncUserId = session?.user?.id ?? null;
      if (activeSyncUserId) {
        // A restored session after a guest period (sign-in event missed or
        // merge previously failed) inherits guest progress before sync.
        mergeChangedAccount = attemptGuestProgressMerge(activeSyncUserId) || mergeChangedAccount;
      }
      activateLocalOwner(activeSyncUserId, mergeChangedAccount);
      set({
        session,
        user: session?.user ?? null,
        syncStatus: session?.user ? 'offline' : 'idle',
      });
      if (session?.user) void queueSync(session.user.id);
    } catch {
      // لا نحذف جلسة موجودة في الذاكرة بسبب فشل شبكي مؤقت.
      activeSyncUserId = get().user?.id ?? null;
      activateLocalOwner(activeSyncUserId);
    } finally {
      set({ loading: false, initialized: true });
    }

    supabase.auth.onAuthStateChange((event, newSession) => {
      // Guest mode wins over leftover-session events (INITIAL_SESSION /
      // TOKEN_REFRESHED after a failed local sign-out): never resurrect
      // the previous account; retry the local-scope sign-out instead.
      if (authEventAction(get().skipped, event, !!newSession) === 'suppress-guest') {
        activeSyncUserId = null;
        set({ user: null, session: null, loading: false, syncStatus: 'idle', syncError: null });
        void supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        return;
      }
      const userId = newSession?.user?.id ?? null;
      const previousUserId = get().user?.id ?? null;
      if (event === 'SIGNED_IN' && userId) {
        // Guest progress merges into the account bucket before the owner
        // switch and before any cloud sync; guest bucket then clears.
        let mergeChangedAccount = false;
        performSignInRestore(userId, {
          mergeGuestProgress: (id) => { mergeChangedAccount = attemptGuestProgressMerge(id); },
          clearSkipped: () => { authStorage.remove('skipped'); set({ skipped: false }); },
          activateOwner: (id) => {
            activeSyncUserId = id;
            activateLocalOwner(id, mergeChangedAccount);
          },
          queueMergeSync: (id) => { void queueSync(id); },
        });
        set({
          session: newSession,
          user: newSession?.user ?? null,
          loading: false,
          syncStatus: previousUserId === userId ? get().syncStatus : 'offline',
          syncError: get().syncError,
        });
        return;
      }
      // A session surfacing while the local owner is still guest (missed
      // SIGNED_IN) inherits guest progress before account activation.
      let mergeChangedAccount = false;
      let mergedGuestHere = false;
      if (userId && (getLocalDataOwner() === 'guest' || hasGuestMergeJournal())) {
        mergeChangedAccount = attemptGuestProgressMerge(userId);
        mergedGuestHere = true;
        authStorage.remove('skipped');
        set({ skipped: false });
      }
      activeSyncUserId = userId;
      activateLocalOwner(userId, mergeChangedAccount);
      set({
        session: newSession,
        user: newSession?.user ?? null,
        loading: false,
        syncStatus: userId
          ? (previousUserId === userId ? get().syncStatus : 'offline')
          : 'idle',
        syncError: userId ? get().syncError : null,
      });
      if (userId && mergedGuestHere) void queueSync(userId);
    });
  },

  signUp: async (email, password, username) => {
    if (!supabaseConfigured) return { error: notConfiguredError() };
    set({ loading: true });
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        // بدون emailRedirectTo يعود Supabase إلى Site URL الافتراضي
        // (localhost) فيفشل التأكيد على الهاتف رغم تفعيل الحساب.
        options: { data: { username: username.trim() }, emailRedirectTo: AUTH_REDIRECT_URL },
      });
      return { error };
    } catch (error) {
      return { error: networkError(error) };
    } finally {
      set({ loading: false });
    }
  },

  signIn: async (emailOrUsername, password) => {
    if (!supabaseConfigured) return { error: notConfiguredError() };
    set({ loading: true });
    try {
      const identifier = emailOrUsername.trim();
      let email = identifier;
      if (!identifier.includes('@')) {
        const { data: resolvedEmail, error: lookupError } = await supabase.rpc(
          'get_email_by_username',
          { p_username: identifier.toLocaleLowerCase('en-US') }
        );
        if (lookupError) throw lookupError;
        if (typeof resolvedEmail !== 'string' || !resolvedEmail) {
          return {
            error: {
              name: 'AuthApiError',
              message: 'بيانات الدخول غير صحيحة، يرجى التحقق من اسم المستخدم وكلمة المرور',
              status: 400,
            } as AuthError,
          };
        }
        email = resolvedEmail;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
    } catch (error) {
      return { error: networkError(error) };
    } finally {
      set({ loading: false });
    }
  },

  signInWithGoogle: async () => {
    if (!supabaseConfigured) return { error: notConfiguredError() };
    set({ loading: true });
    try {
      const googleEnabled = await isGoogleProviderEnabled();
      if (googleEnabled !== true) {
        return {
          error: {
            name: 'AuthApiError',
            message: arabicAuthErrorMessage({
              code: googleEnabled === false ? 'provider_not_enabled' : 'provider_availability_unknown',
            }),
            status: googleEnabled === false ? 400 : 0,
            code: googleEnabled === false ? 'provider_not_enabled' : 'provider_availability_unknown',
          } as AuthError,
        };
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: AUTH_REDIRECT_URL, skipBrowserRedirect: true },
      });
      if (error) {
        return {
          error: {
            ...error,
            message: arabicAuthErrorMessage(error),
          } as AuthError,
        };
      }
      if (!data?.url) {
        return {
          error: {
            name: 'AuthApiError',
            message: 'تعذر بدء تسجيل الدخول بجوجل. حاول مرة أخرى.',
            status: 400,
          } as AuthError,
        };
      }
      const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT_URL);
      // إلغاء المتصفح أو إغلاقه ليس خطأً: نعيد الحالة فقط دون رسالة.
      if (result.type !== 'success') {
        return { error: null, cancelled: true };
      }
      // يثبّت الجلسة (setSession)؛ وصول الجلسة للمخزن يفعّل حارس التنقل
      // في app/_layout.tsx فينقل المستخدم للرئيسية تلقائياً.
      await completeAuthRedirect(result.url);
      if (useAuthStore.getState().user) return { error: null };
      return {
        error: {
          name: 'AuthApiError',
          message: 'تعذر تثبيت جلسة تسجيل الدخول بجوجل. حاول مرة أخرى.',
          status: 400,
        } as AuthError,
      };
    } catch (error) {
      return { error: networkError(error) };
    } finally {
      set({ loading: false });
    }
  },

  signOut: async () => {
    if (get().skipped) {
      // Guest mode: never queue account sync, never global sign-out.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      activeSyncUserId = null;
      set({ user: null, session: null, syncStatus: 'idle', syncError: null });
      return { error: null };
    }
    set({ loading: true });
    try {
      if (activeSyncUserId) {
        const synced = await queueSync(activeSyncUserId);
        if (!synced) return { error: signOutSyncError() };
      }
      const { error } = await supabase.auth.signOut();
      if (error) return { error };
      activeSyncUserId = null;
      activateLocalOwner(null);
      authStorage.remove('skipped');
      set({ user: null, session: null, skipped: false, syncStatus: 'idle', syncError: null });
      return { error: null };
    } catch (error) {
      return { error: networkError(error) };
    } finally {
      set({ loading: false });
    }
  },

  skip: async () => {
    // A guest period gets an epoch so its progress merges exactly once.
    ensureGuestEpoch();
    await performGuestSkip({
      signOut: (options) => supabase.auth.signOut(options),
      cancelSync: () => {
        syncGeneration++;
        activeSyncUserId = null;
        if (syncTimeout) clearTimeout(syncTimeout);
        syncTimeout = null;
      },
      activateGuestOwner: () => activateLocalOwner(null),
      applyGuestState: () => {
        authStorage.set('skipped', true);
        set({ user: null, session: null, skipped: true, syncStatus: 'idle', syncError: null });
      },
      logError: (error) => console.error('Guest skip local sign-out failed:', error),
    });
  },

  resetSkip: () => {
    authStorage.remove('skipped');
    set({ skipped: false });
  },

  retrySync: async () => {
    const userId = get().user?.id;
    if (shouldSync({ skipped: get().skipped, userId: userId ?? null, activeSyncUserId })) {
      const mergeChangedAccount = attemptGuestProgressMerge(userId as string);
      if (mergeChangedAccount) activateLocalOwner(userId as string, true);
      await queueSync(userId as string);
    }
  },
}));

useStreakStore.subscribe(() => {
  if (activeSyncUserId && !hydratingCloud) scheduleSync();
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    const { user, skipped } = useAuthStore.getState();
    const userId = user?.id ?? null;
    if (shouldSync({ skipped, userId, activeSyncUserId })) void queueSync(userId as string);
  }
});
