// app/_layout.tsx
// Root Layout — RTL + Fonts + Deep Link handler + SafeArea + Auth Guard

import React, { useEffect } from 'react';
import { I18nManager, Platform, AppState } from 'react-native';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import {
  Cairo_400Regular,
  Cairo_700Bold,
} from '@expo-google-fonts/cairo';
import { Amiri_400Regular } from '@expo-google-fonts/amiri';
import { useLastNotificationResponse, clearLastNotificationResponse } from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useStreakStore } from '@/store/useStreakStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useUpdates } from '@/hooks/useUpdates';
import { ToastProvider } from '@/components/ui/Toast';
import { handleNotificationAction } from '@/hooks/useNotifications';

// ─── RTL إلزامي ───────────────────────────────────────────────
I18nManager.forceRTL(true);
I18nManager.allowRTL(true);

// ─── إبقاء SplashScreen حتى تحميل الخطوط والتحقق ─────────────────────
SplashScreen.preventAutoHideAsync();

// ─── مكون معالجة الإشعارات (للهواتف فقط) ──────────────────────
const NotificationHandler = ({ ready }: { ready: boolean }) => {
  const response = useLastNotificationResponse();
  const router = useRouter();
  const segments = useSegments();
  const session = useAuthStore((s) => s.session);
  const skipped = useAuthStore((s) => s.skipped);
  const handledResponse = React.useRef<object | null>(null);
  const [pendingUrl, setPendingUrl] = React.useState<string | null>(null);
  const userId = session?.user?.id;

  useEffect(() => {
    if (!ready) return;
    const url = response?.notification?.request?.content?.data?.url;
    if (typeof url !== 'string' || (!session && !skipped)) return;
    if (!response || handledResponse.current === response) return;
    // Wave 3: زرّا الإشعار (إنهاء الورد / تأجيل 30 دقيقة) يعالَجـان هنا
    // ولا يفتحان التطبيق — النقرة العادية وحدها تنتقل عبر data.url.
    const actionId = response.actionIdentifier;
    if (actionId === 'MARK_DONE' || actionId === 'SNOOZE_30') {
      handledResponse.current = response;
      clearLastNotificationResponse();
      // 01-2: لا رفض غير معالَج — فشل التأجيل/الإكمال يُسجَّل ولا يضيع صامتًا.
      void handleNotificationAction(response).catch((error) => {
        console.error('Failed to handle notification action:', error);
      });
      return;
    }
    setPendingUrl(url);
  }, [response, router, ready, segments, session, skipped, userId]);

  useEffect(() => {
    if (!ready || !pendingUrl || (!session && !skipped)) return;
    const url = pendingUrl;
    setPendingUrl(null);
    if (response) handledResponse.current = response;
    clearLastNotificationResponse();
    if (segments[0] === 'auth') {
      router.replace(url as never);
    } else {
      router.push(url as never);
    }
  }, [pendingUrl, response, router, ready, segments, session, skipped]);

  return null;
};

const RootLayout = () => {
  const { mode, colors } = useAppTheme();
  // يفحص وينزّل بهدوء دون انتظار أو تنبيه أو إعادة تشغيل مفاجئة.
  useUpdates();

  const checkAndResetIfNewDay = useTasbeehStore(
    (state) => state.checkAndResetIfNewDay
  );

  const session = useAuthStore((s) => s.session);
  const skipped = useAuthStore((s) => s.skipped);
  const loading = useAuthStore((s) => s.loading);
  const initialized = useAuthStore((s) => s.initialized);
  const initializeAuth = useAuthStore((s) => s.initialize);

  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();

  // ─── تحميل الخطوط ────────────────────────────────────────────
  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_700Bold,
    Amiri_400Regular,
    KFGQPC_Hafs: require('../assets/fonts/KFGQPC_Hafs.ttf'),
  });

  // ─── تهيئة نظام المصادقة والأمان ──────────────────────────────
  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  // ─── حماية المسارات والتوجيه التلقائي (Auth Guard) ──────────────
  useEffect(() => {
    if (!fontsLoaded || !initialized || loading) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!session && !skipped) {
      // إذا لم يكن مسجلاً ولم يتخطَ، نوجهه لشاشة الدخول
      if (!inAuthGroup) {
        router.replace('/auth/login');
      }
    } else {
      // إذا كان مسجلاً أو متخطياً وهو في صفحة الدخول، نوجهه للرئيسية —
      // ما عدا شاشتي الـ callback وإعادة تعيين كلمة المرور: الأولى يجب أن
      // تُكمل معالجة رابط العودة، والثانية هي وجهة رابط الاستعادة بعد
      // تثبيت الجلسة، فطردهما للرئيسية يكسر الاستعادة.
      if (inAuthGroup && pathname !== '/auth/callback' && pathname !== '/auth/reset-password') {
        router.replace('/(tabs)');
      }
    }
  }, [session, skipped, loading, segments, pathname, fontsLoaded, initialized]);

  // ─── إخفاء SplashScreen بعد التحميل الكامل ─────────────────────
  useEffect(() => {
    if (fontsLoaded && initialized) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, initialized]);

  // ─── Reset يومي وفحص السلسلة عند فتح التطبيق ────────────────────────
  useEffect(() => {
    if (fontsLoaded) {
      checkAndResetIfNewDay();
    }
  }, [fontsLoaded, checkAndResetIfNewDay]);

  const checkStreakOnAppOpen = useStreakStore((s) => s.checkStreakOnAppOpen);
  useEffect(() => {
    if (fontsLoaded) {
      checkStreakOnAppOpen();
    }
  }, [fontsLoaded, checkStreakOnAppOpen]);

  // ─── إعادة فحص اليوم عند عودة التطبيق للمقدمة ─────────────────────
  // (كان التقدم يبقى قديماً إذا بقي التطبيق مفتوحاً بعد منتصف الليل)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkAndResetIfNewDay();
        checkStreakOnAppOpen();
      }
    });
    return () => subscription.remove();
  }, [checkAndResetIfNewDay, checkStreakOnAppOpen]);

  // ─── انتظار الخطوط ونظام التحقق ────────────────────────────────
  if (!fontsLoaded || !initialized) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider style={{ backgroundColor: colors.background }}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} backgroundColor={colors.background} />
        {Platform.OS !== 'web' && <NotificationHandler ready={fontsLoaded && initialized && !loading} />}
        <ToastProvider>
        <Stack
          screenOptions={{
            headerStyle: {
              backgroundColor: colors.background,
            },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: {
              fontFamily: typography.fonts.uiBold,
              fontSize: typography.sizes.lg,
            },
            headerBackTitle: 'رجوع',
            contentStyle: {
              backgroundColor: colors.background,
            },
            animation: 'slide_from_left',
          }}
        >
          <Stack.Screen
            name="(tabs)"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="auth/login"
            options={{
              headerShown: false,
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="auth/signup"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="auth/verify"
            options={{
              headerShown: false,
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="auth/reset-password"
            options={{
              headerShown: false,
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="auth/callback"
            options={{
              headerShown: false,
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="group/[groupId]"
            options={{
              title: '',
            }}
          />
          <Stack.Screen
            name="athkar/[category]"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="favorites"
            options={{
              title: 'المفضلة',
            }}
          />
          <Stack.Screen
            name="weekly-stats"
            options={{
              title: 'الإحصاءات الأسبوعية',
            }}
          />
          <Stack.Screen
            name="search"
            options={{
              title: 'البحث',
            }}
          />
        </Stack>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default RootLayout;
