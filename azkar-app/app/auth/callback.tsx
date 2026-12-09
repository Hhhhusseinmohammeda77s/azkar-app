// app/auth/callback.tsx
// شاشة استقبال روابط العودة من Supabase (تأكيد البريد، استعادة كلمة المرور).
// تقرأ الرابط الكامل — بما فيه الـ fragment الذي يحمل الرموز في التدفق
// الضمني — وتمرره إلى completeAuthRedirect، ثم توجه المستخدم حسب النتيجة:
// جلسة عادية → الرئيسية، استعادة → شاشة إعادة تعيين كلمة المرور.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { arabicAuthErrorMessage, completeAuthRedirect } from '@/utils/authCallback';

const CallbackScreen = () => {
  const { colors, glassStyles, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();

  // useURL يعيد الرابط الذي فتح التطبيق (مع الـ fragment). getInitialURL
  // احتياط لبداية باردة قد يتأخر فيها useURL عن أول عرض.
  const url = Linking.useURL();
  const [initialUrl, setInitialUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(true);
  const processedUrl = useRef<string | null>(null);
  const lastUrl = useRef<string | null>(null);

  useEffect(() => {
    Linking.getInitialURL()
      .then(setInitialUrl)
      .catch(() => undefined);
  }, []);

  const incomingUrl = url ?? initialUrl;

  useEffect(() => {
    if (incomingUrl) lastUrl.current = incomingUrl;
  }, [incomingUrl]);

  const processUrl = useCallback(
    (targetUrl: string) => {
      setProcessing(true);
      setErrorMsg(null);
      completeAuthRedirect(targetUrl)
        .then((result) => {
          if (result === 'signedIn') {
            router.replace('/');
          } else if (result === 'recovery') {
            router.replace({ pathname: '/auth/reset-password', params: { recovery: '1' } });
          } else {
            setErrorMsg('هذا الرابط غير صالح أو منتهٍ. اطلب رابطاً جديداً وحاول مرة أخرى.');
            setProcessing(false);
          }
        })
        .catch((error: unknown) => {
          setErrorMsg(arabicAuthErrorMessage(error));
          setProcessing(false);
        });
    },
    [router]
  );

  // عالج أول رابط يصل مرة واحدة فقط (قد يصل الرابط نفسه عبر useURL
  // وعبر getInitialURL، والمساعد نفسه يمنع المعالجة المكررة أيضاً).
  useEffect(() => {
    if (!incomingUrl || processedUrl.current === incomingUrl) return;
    processedUrl.current = incomingUrl;
    processUrl(incomingUrl);
  }, [incomingUrl, processUrl]);

  // إذا فُتحت الشاشة بدون رابط (تنقّل يدوي)، نعرض الخطأ بعد مهلة قصيرة.
  useEffect(() => {
    if (incomingUrl) return;
    const timer = setTimeout(() => {
      setProcessing(false);
      setErrorMsg('لم يصل رابط تأكيد. افتح رابط التأكيد من بريدك الإلكتروني.');
    }, 3000);
    return () => clearTimeout(timer);
  }, [incomingUrl]);

  const handleRetry = () => {
    const retryUrl = lastUrl.current;
    if (!retryUrl) {
      router.replace('/auth/login');
      return;
    }
    processedUrl.current = retryUrl;
    processUrl(retryUrl);
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(100).springify().damping(15)}
        style={styles.container}
      >
        <View style={[styles.card, glassStyles.glassPanelLg]}>
          <View style={styles.iconCircle}>
            <Ionicons accessible={false}
              name={errorMsg ? 'alert-circle-outline' : 'mail-open-outline'}
              size={48}
              color={errorMsg ? colors.danger : colors.secondary}
            />
          </View>

          <Text style={styles.title}>
            {errorMsg ? 'تعذر إتمام التأكيد' : 'جارٍ تأكيد بريدك…'}
          </Text>

          {processing && !errorMsg ? (
            <>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.desc}>لحظات ويتم تفعيل حسابك.</Text>
            </>
          ) : (
            errorMsg && (
              <>
                <Text style={styles.desc}>{errorMsg}</Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.btnSubmit,
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={handleRetry}
                >
                  <Text style={styles.btnSubmitText}>إعادة المحاولة</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.btnSecondary,
                    pressed && { opacity: 0.8 },
                  ]}
                  onPress={() => router.replace('/auth/login')}
                >
                  <Text style={styles.btnSecondaryText}>العودة لتسجيل الدخول</Text>
                </Pressable>
              </>
            )
          )}
        </View>
      </Animated.View>
    </ScrollView>
  );
};

export default CallbackScreen;

const createScreenStyles = (colors: Colors) =>
  StyleSheet.create({
    scrollContent: {
      flexGrow: 1,
      backgroundColor: colors.background,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
    },
    card: {
      width: '100%',
      padding: spacing.lg,
      alignItems: 'center',
    },
    iconCircle: {
      width: 90,
      height: 90,
      borderRadius: 45,
      backgroundColor: colors.secondarySurface,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    title: {
      fontFamily: typography.fonts.uiBold,
      fontSize: typography.sizes.lg,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.md,
    },
    desc: {
      fontFamily: typography.fonts.ui,
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 22,
      marginBottom: spacing.lg,
    },
    btnSubmit: {
      backgroundColor: colors.primary,
      height: 48,
      width: '100%',
      borderRadius: radius.md,
      justifyContent: 'center',
      alignItems: 'center',
    },
    btnSubmitText: {
      fontFamily: typography.fonts.uiBold,
      fontSize: typography.sizes.base,
      color: colors.background,
    },
    btnSecondary: {
      height: 48,
      width: '100%',
      borderRadius: radius.md,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: spacing.sm,
    },
    btnSecondaryText: {
      fontFamily: typography.fonts.ui,
      fontSize: 14,
      color: colors.textSecondary,
    },
  });
