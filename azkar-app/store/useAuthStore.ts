import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import { supabase } from '@/utils/supabase';
import { useStreakStore } from './useStreakStore';
import type { User, Session } from '@supabase/supabase-js';

const authStorage = createMMKV({ id: 'auth-storage' });

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  skipped: boolean;
  initialized: boolean;

  // Actions
  initialize: () => Promise<void>;
  signUp: (email: string, password: string,username: string) => Promise<{ error: any }>;
  signIn: (emailOrUsername: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  skip: () => void;
  resetSkip: () => void;
}

// دمج البيانات المحلية مع البيانات السحابية عند تسجيل الدخول
const mergeAndSyncData = async (userId: string) => {
  try {
    // 1. جلب البيانات المحلية من MMKV
    const localState = useStreakStore.getState();

    // 2. جلب البيانات السحابية الحالية للمستخدم
    const { data: cloudData, error } = await supabase
      .from('user_progress')
      .select('*')
      .eq('id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      // PGRST116 تعني عدم وجود سجل للمستخدم بعد (جديد)
      throw error;
    }

    let mergedTotal = localState.totalAthkarCount;
    let mergedCurrentStreak = localState.currentStreak;
    let mergedLongestStreak = localState.longestStreak;
    let mergedHistory = { ...localState.completionHistory };
    let mergedGrace = [...localState.graceUsedDates];

    if (cloudData) {
      // دمج الأعداد والـ Streaks (الأخذ بالأكبر)
      mergedTotal = Math.max(localState.totalAthkarCount, cloudData.total_athkar_count || 0);
      mergedLongestStreak = Math.max(localState.longestStreak, cloudData.longest_streak || 0);

      // دمج السلسلة الحالية (نأخذ القيمة الأحدث بناءً على تاريخ آخر إتمام)
      mergedCurrentStreak = Math.max(localState.currentStreak, cloudData.current_streak || 0);

      // دمج سجلات الإتمام
      const cloudHistory = cloudData.completion_history || {};
      mergedHistory = { ...cloudHistory, ...localState.completionHistory };

      // دمج تواريخ السماح الفريدة
      const cloudGrace = cloudData.grace_used_dates || [];
      mergedGrace = Array.from(new Set([...cloudGrace, ...localState.graceUsedDates]));
    }

    // 3. تحديث المتجر المحلي بالبيانات المدمجة
    useStreakStore.setState({
      totalAthkarCount: mergedTotal,
      currentStreak: mergedCurrentStreak,
      longestStreak: mergedLongestStreak,
      completionHistory: mergedHistory,
      graceUsedDates: mergedGrace,
    });

    // 4. حفظ البيانات المدمجة في السحابة
    await supabase.from('user_progress').upsert({
      id: userId,
      total_athkar_count: mergedTotal,
      current_streak: mergedCurrentStreak,
      longest_streak: mergedLongestStreak,
      completion_history: mergedHistory,
      grace_used_dates: mergedGrace,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Failed to merge and sync data:', err);
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  loading: true,
  skipped: authStorage.getBoolean('skipped') ?? false,
  initialized: false,

  initialize: async () => {
    if (get().initialized) return;

    // 1. جلب الجلسة الحالية من التخزين الآمن
    const { data: { session } } = await supabase.auth.getSession();
    
    set({
      session,
      user: session?.user ?? null,
      loading: false,
      initialized: true,
    });

    // 2. الاستماع لتغيرات الجلسة (تسجيل دخول، تسجيل خروج، إلخ)
    supabase.auth.onAuthStateChange(async (event, newSession) => {
      set({
        session: newSession,
        user: newSession?.user ?? null,
        loading: false,
      });

      if (event === 'SIGNED_IN' && newSession?.user) {
        // عند تسجيل الدخول الناجح، نقوم بدمج ومزامنة البيانات مباشرة
        await mergeAndSyncData(newSession.user.id);
      }
    });
  },

  signUp: async (email, password, username) => {
    set({ loading: true });
    
    // إنشاء الحساب في نظام المصادقة بـ Supabase
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
        },
      },
    });

    set({ loading: false });
    return { error };
  },

  signIn: async (emailOrUsername, password) => {
    set({ loading: true });

    let email = emailOrUsername;

    // إذا لم يكن بريداً إلكترونياً، نفترض أنه اسم مستخدم ونبحث عنه في قاعدة البيانات
    if (!emailOrUsername.includes('@')) {
      try {
        const { data, error } = await supabase
          .from('user_profiles') // سننشئ هذا الجدول لتخزين معلومات المستخدم
          .select('email')
          .eq('username', emailOrUsername)
          .single();

        if (data?.email) {
          email = data.email;
        }
      } catch {
        // إذا فشل البحث، نترك الإيميل كما هو ليدعه يفشل في Supabase
      }
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    set({ loading: false });
    return { error };
  },

  signOut: async () => {
    set({ loading: true });
    await supabase.auth.signOut();
    authStorage.remove('skipped');
    set({ user: null, session: null, skipped: false, loading: false });
  },

  skip: () => {
    authStorage.set('skipped', true);
    set({ skipped: true });
  },

  resetSkip: () => {
    authStorage.remove('skipped');
    set({ skipped: false });
  },
}));

// ─── اشتراك ذكي لمزامنة البيانات السحابية تلقائياً عند أي تعديل للورد ───
useStreakStore.subscribe(async (state) => {
  const session = (await supabase.auth.getSession()).data.session;
  if (session?.user) {
    try {
      await supabase.from('user_progress').upsert({
        id: session.user.id,
        total_athkar_count: state.totalAthkarCount,
        current_streak: state.currentStreak,
        longest_streak: state.longestStreak,
        completion_history: state.completionHistory,
        grace_used_dates: state.graceUsedDates,
        updated_at: new Date().toISOString(),
      });
    } catch {
      // فشل صامت في حالة عدم وجود إنترنت (سيعاد المزامنة عند الفتح القادم)
    }
  }
});
