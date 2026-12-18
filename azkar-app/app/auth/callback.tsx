// app/auth/callback.tsx
// استقبال روابط تأكيد البريد واستعادة كلمة المرور، بما فيها أخطاء Supabase.
// الرابط القديم لا يُعاد تشغيله؛ يطلب المستخدم رابطاً جديداً من داخل التطبيق.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import {
  arabicAuthErrorMessage,
  completeAuthRedirect,
  getAuthEmailPurpose,
  sendFreshAuthLink,
  type AuthEmailPurpose,
} from '@/utils/authCallback';
import { supabase } from '@/utils/supabase';

const CallbackScreen = () => {
  const { colors, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();

  const url = Linking.useURL();
  const [initialUrl, setInitialUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(true);
  const [resending, setResending] = useState(false);
  const [email, setEmail] = useState('');
  const [purpose, setPurpose] = useState<AuthEmailPurpose>('signup');
  const processedUrl = useRef<string | null>(null);

  useEffect(() => {
    Linking.getInitialURL()
      .then(setInitialUrl)
      .catch(() => undefined);
  }, []);

  const incomingUrl = url ?? initialUrl;

  const processUrl = useCallback(
    (targetUrl: string) => {
      setPurpose(getAuthEmailPurpose(targetUrl));
      setProcessing(true);
      setErrorMsg(null);
      setSuccessMsg(null);
      completeAuthRedirect(targetUrl)
        .then((result) => {
          if (result === 'signedIn') {
            router.replace('/');
          } else if (result === 'recovery') {
            router.replace({ pathname: '/auth/reset-password', params: { recovery: '1' } });
          } else {
            setErrorMsg('هذا الرابط غير صالح أو منتهٍ. اطلب رابطًا جديدًا وحاول مرة أخرى.');
            setProcessing(false);
          }
        })
        .catch((error: unknown) => {
          setErrorMsg(arabicAuthErrorMessage(error));
          setProcessing(false);
        });
    },
    [router],
  );

  useEffect(() => {
    if (!incomingUrl || processedUrl.current === incomingUrl) return;
    processedUrl.current = incomingUrl;
    processUrl(incomingUrl);
  }, [incomingUrl, processUrl]);

  useEffect(() => {
    if (incomingUrl) return;
    // Google sign-in and email links can land here after the session was
    // already established elsewhere; a live session means success, not error.
    let cancelled = false;
    const timer = setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => {
        if (cancelled) return;
        if (data.session) {
          router.replace('/');
        } else {
          setProcessing(false);
          setErrorMsg('لم يصل رابط تأكيد. يمكنك طلب رابط جديد من هنا.');
        }
      }).catch(() => {
        if (cancelled) return;
        setProcessing(false);
        setErrorMsg('لم يصل رابط تأكيد. يمكنك طلب رابط جديد من هنا.');
      });
    }, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [incomingUrl, router]);

  const handleSendFreshLink = async () => {
    const normalizedEmail = email.trim();
    if (resending) return;
    setSuccessMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMsg('أدخل بريدك الإلكتروني بصيغة صحيحة لإرسال رابط جديد.');
      return;
    }

    setResending(true);
    setErrorMsg(null);
    try {
      const { error } = await sendFreshAuthLink(normalizedEmail, purpose);
      if (error) throw error;
      setSuccessMsg('تم إرسال رابط جديد. استخدم أحدث رسالة فقط؛ الروابط السابقة لم تعد تعمل، وتنتهي صلاحية الرابط الجديد بعد ساعة.');
    } catch (error) {
      setErrorMsg(arabicAuthErrorMessage(error));
    } finally {
      setResending(false);
    }
  };

  const busy = processing || resending;

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={[styles.scrollContent, fontScale > 1 && styles.scrollContentLargeText]} keyboardShouldPersistTaps="handled">
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(100).springify().damping(15)}
          style={styles.container}
        >
          <View style={[styles.card, glassStyles.glassPanelLg]}>
            <View style={styles.iconCircle}>
              <Ionicons
                accessible={false}
                name={errorMsg ? 'alert-circle-outline' : 'mail-open-outline'}
                size={48}
                color={errorMsg ? colors.danger : colors.secondary}
              />
            </View>

            <Text style={styles.title}>
              {processing ? 'جارٍ التحقق من الرابط…' : 'تعذر استخدام الرابط'}
            </Text>

            {processing ? (
              <>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.desc}>لحظات ونتحقق من الرابط.</Text>
              </>
            ) : (
              <>
                {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
                {successMsg && <Text style={styles.successText}>{successMsg}</Text>}
                <Text style={styles.inputLabel}>البريد الإلكتروني</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  editable={!resending}
                  placeholder="أدخل بريدك الإلكتروني"
                  placeholderTextColor={colors.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  accessibilityLabel="البريد الإلكتروني لإرسال رابط جديد"
                />
                <Pressable
                  style={({ pressed }) => [
                    styles.btnSubmit,
                    pressed && { opacity: 0.9 },
                    resending && styles.disabledButton,
                  ]}
                  onPress={handleSendFreshLink}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={purpose === 'recovery' ? 'إرسال رابط استعادة جديد' : 'إرسال رابط تأكيد جديد'}
                >
                  {resending ? (
                    <ActivityIndicator color={colors.background} />
                  ) : (
                    <Text style={styles.btnSubmitText}>
                      {purpose === 'recovery' ? 'إرسال رابط استعادة جديد' : 'إرسال رابط تأكيد جديد'}
                    </Text>
                  )}
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.8 }]}
                  onPress={() => router.replace('/auth/login')}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="العودة لتسجيل الدخول"
                >
                  <Text style={styles.btnSecondaryText}>العودة لتسجيل الدخول</Text>
                </Pressable>
              </>
            )}
          </View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default CallbackScreen;

const createScreenStyles = (colors: Colors) =>
  StyleSheet.create({
    keyboardContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      flexGrow: 1,
      backgroundColor: colors.background,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
    },
    scrollContentLargeText: {
      justifyContent: 'flex-start',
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
    errorText: {
      fontFamily: typography.fonts.ui,
      fontSize: typography.sizes.sm,
      lineHeight: typography.sizes.sm * typography.lineHeights.ui,
      color: colors.dangerText,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    successText: {
      fontFamily: typography.fonts.ui,
      fontSize: typography.sizes.sm,
      lineHeight: typography.sizes.sm * typography.lineHeights.ui,
      color: colors.primary,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    inputLabel: {
      alignSelf: 'stretch',
      fontFamily: typography.fonts.uiBold,
      fontSize: typography.sizes.sm,
      color: colors.textPrimary,
      textAlign: 'auto',
      marginBottom: spacing.xs,
    },
    input: {
      alignSelf: 'stretch',
      minHeight: 48,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.surfaceBorder,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      fontFamily: typography.fonts.ui,
      fontSize: typography.sizes.base,
      color: colors.textPrimary,
      textAlign: 'auto',
      marginBottom: spacing.md,
    },
    btnSubmit: {
      backgroundColor: colors.primary,
      minHeight: 48,
      paddingVertical: spacing.xs,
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
      minHeight: 48,
      paddingVertical: spacing.xs,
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
    disabledButton: {
      opacity: 0.6,
    },
  });
