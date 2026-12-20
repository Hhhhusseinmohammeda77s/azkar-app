import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { AppState } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/utils/supabase';
import { AUTH_REDIRECT_URL, arabicAuthErrorMessage, completeAuthRedirect, isGoogleProviderEnabled } from '@/utils/authCallback';
import { useStreakStore } from './useStreakStore';
import { useTasbeehStore } from './useTasbeehStore';
import { useCustomZekrStore } from './useCustomZekrStore';
import { usePreferenceStore } from './usePreferenceStore';
import { useCustomGroupsStore } from './useCustomGroupsStore';
import { useReaderStore } from './useReaderStore';
import { setLocalDataOwner } from '@/utils/localOwnerStorage';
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
  initialize: () => Promise<void>;
  signUp: (email: string, password: string, username: string) => Promise<{ error: AuthError | null }>;
  signIn: (emailOrUsername: string, password: string) => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null; cancelled?: boolean }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  skip: () => void;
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

const activateLocalOwner = (userId: string | null) => {
  if (!setLocalDataOwner(userId)) return;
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

const isCurrentSync = (userId: string, generation: number) =>
  activeSyncUserId === userId && syncGeneration === generation;

const uploadSnapshot = async (userId: string, merge: boolean) => {
  const generation = syncGeneration;
  if (!isCurrentSync(userId, generation)) return;
  useAuthStore.setState({ syncStatus: 'syncing', syncError: null });

  try {
    const localState = useStreakStore.getState();
    let cloudData: {
      total_athkar_count?: number;
      current_streak?: number;
      longest_streak?: number;
      completion_history?: Record<string, { morning: boolean; evening: boolean; sleep: boolean }>;
      grace_used_dates?: string[];
    } | null = null;

    if (merge) {
      const { data, error } = await supabase
        .from('user_progress')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!isCurrentSync(userId, generation)) return;
      cloudData = data;
    }

    let totalAthkarCount = localState.totalAthkarCount;
    let currentStreak = localState.currentStreak;
    let longestStreak = localState.longestStreak;
    let lastCompletedDate = localState.lastCompletedDate;
    let completionHistory = { ...localState.completionHistory };
    let graceUsedDates = [...localState.graceUsedDates];

    if (cloudData) {
      totalAthkarCount = Math.max(totalAthkarCount, cloudData.total_athkar_count || 0);
      longestStreak = Math.max(longestStreak, cloudData.longest_streak || 0);
      const cloudHistory = cloudData.completion_history || {};
      completionHistory = { ...cloudHistory, ...localState.completionHistory };
      const cloudLatestDate = Object.keys(cloudHistory)
        .filter((date) => cloudHistory[date]?.morning && cloudHistory[date]?.evening)
        .sort()
        .pop() ?? null;
      if (cloudLatestDate && (!lastCompletedDate || cloudLatestDate > lastCompletedDate)) {
        currentStreak = cloudData.current_streak || 0;
        lastCompletedDate = cloudLatestDate;
      }
      graceUsedDates = Array.from(new Set([...(cloudData.grace_used_dates || []), ...graceUsedDates]));
    }

    // النشاط الذي حدث أثناء القراءة لا يُستبدل بلقطة أقدم.
    const latestState = useStreakStore.getState();
    completionHistory = { ...completionHistory, ...latestState.completionHistory };
    totalAthkarCount = Math.max(totalAthkarCount, latestState.totalAthkarCount);
    longestStreak = Math.max(longestStreak, latestState.longestStreak);
    if (latestState.lastCompletedDate && (!lastCompletedDate || latestState.lastCompletedDate >= lastCompletedDate)) {
      lastCompletedDate = latestState.lastCompletedDate;
      currentStreak = latestState.currentStreak;
    }
    graceUsedDates = Array.from(new Set([...graceUsedDates, ...latestState.graceUsedDates]));

    const snapshot = {
      totalAthkarCount,
      currentStreak,
      longestStreak,
      lastCompletedDate,
      completionHistory,
      graceUsedDates,
    };
    if (isCurrentSync(userId, generation)) {
      hydrateCloudSnapshot(snapshot);
      const { error } = await supabase.from('user_progress').upsert({
        id: userId,
        total_athkar_count: totalAthkarCount,
        current_streak: currentStreak,
        longest_streak: longestStreak,
        completion_history: completionHistory,
        grace_used_dates: graceUsedDates,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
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

const queueSync = (userId: string, merge: boolean): Promise<boolean> => {
  const generation = syncGeneration;
  syncQueue = syncQueue.then(async () => {
    if (!isCurrentSync(userId, generation)) return;
    if (syncTimeout) clearTimeout(syncTimeout);
    syncTimeout = null;
    await uploadSnapshot(userId, merge);
    // لا تسمح لردّ قديم بالعودة بعد تغيير الحساب.
    if (!isCurrentSync(userId, syncGeneration)) return;
  });
  return syncQueue.then(() =>
    isCurrentSync(userId, generation) && useAuthStore.getState().syncStatus === 'synced'
  );
};

const scheduleSync = () => {
  const userId = activeSyncUserId;
  if (!userId || hydratingCloud) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    syncTimeout = null;
    void queueSync(userId, false);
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

  initialize: async () => {
    if (get().initialized) return;
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      activeSyncUserId = session?.user?.id ?? null;
      activateLocalOwner(activeSyncUserId);
      set({
        session,
        user: session?.user ?? null,
        syncStatus: session?.user ? 'offline' : 'idle',
      });
      if (session?.user) void queueSync(session.user.id, true);
    } catch {
      // لا نحذف جلسة موجودة في الذاكرة بسبب فشل شبكي مؤقت.
      activeSyncUserId = get().user?.id ?? null;
      activateLocalOwner(activeSyncUserId);
    } finally {
      set({ loading: false, initialized: true });
    }

    supabase.auth.onAuthStateChange((event, newSession) => {
      const userId = newSession?.user?.id ?? null;
      const previousUserId = get().user?.id ?? null;
      activeSyncUserId = userId;
      activateLocalOwner(userId);
      set({
        session: newSession,
        user: newSession?.user ?? null,
        loading: false,
        syncStatus: userId
          ? (previousUserId === userId ? get().syncStatus : 'offline')
          : 'idle',
        syncError: userId ? get().syncError : null,
      });
      if (event === 'SIGNED_IN' && userId) void queueSync(userId, true);
    });
  },

  signUp: async (email, password, username) => {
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
    set({ loading: true });
    try {
      if (activeSyncUserId) {
        const synced = await queueSync(activeSyncUserId, false);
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

  skip: () => {
    activeSyncUserId = null;
    activateLocalOwner(null);
    authStorage.set('skipped', true);
    set({ skipped: true });
  },

  resetSkip: () => {
    authStorage.remove('skipped');
    set({ skipped: false });
  },

  retrySync: async () => {
    const userId = get().user?.id;
    if (userId) await queueSync(userId, true);
  },
}));

useStreakStore.subscribe(() => {
  if (activeSyncUserId && !hydratingCloud) scheduleSync();
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    const userId = useAuthStore.getState().user?.id;
    if (userId) void queueSync(userId, true);
  }
});
