import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useAuthStore } from '@/store/useAuthStore';
import { AUTH_REDIRECT_URL, arabicAuthErrorMessage, isUnconfirmedEmailError } from '@/utils/authCallback';
import { supabase, supabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from '@/utils/supabase';
import { toArabicDigits } from '@/utils/arabicNumbers';

const RESEND_COOLDOWN_SECONDS = 60;

const LoginScreen = () => {
  const { colors, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const signIn = useAuthStore((s) => s.signIn);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const skip = useAuthStore((s) => s.skip);
  const loading = useAuthStore((s) => s.loading);

  const [emailOrUser, setEmailOrUser] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMessage] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [secureText, setSecureText] = useState(true);
  const [resetLoading, setResetLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const setErrorMsg = (message: string | null, resendEmail: string | null = null) => {
    setErrorMessage(message);
    setSuccessMsg(null);
    setUnconfirmedEmail(resendEmail);
  };

  const handleForgotPassword = async () => {
    if (!supabaseConfigured) { setErrorMsg(SUPABASE_NOT_CONFIGURED_MESSAGE); return; }
    const email = emailOrUser.trim();
    if (!email.includes('@')) {
      setErrorMsg('أدخل بريدك الإلكتروني أعلاه لإرسال رابط إعادة التعيين');
      return;
    }
    setErrorMsg(null);
    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        // الرابط يعود إلى شاشة الـ callback التي تثبّت جلسة الاستعادة،
        // ومنها إلى شاشة إعادة تعيين كلمة المرور.
        redirectTo: AUTH_REDIRECT_URL,
      });
      if (error) throw error;
      setErrorMessage(null);
      setSuccessMsg('تم إرسال رابط إعادة تعيين كلمة المرور. استخدم أحدث رسالة فقط؛ الروابط السابقة لم تعد تعمل، وتنتهي صلاحية الرابط الجديد بعد ساعة.');
    } catch (error) {
      setErrorMsg(arabicAuthErrorMessage(error));
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!supabaseConfigured) { setErrorMsg(SUPABASE_NOT_CONFIGURED_MESSAGE); return; }
    const identifier = emailOrUser.trim();
    if (!identifier || !password.trim()) {
      setErrorMsg('يرجى ملء جميع الحقول المطلوبة');
      return;
    }

    setErrorMsg(null);
    const { error } = await signIn(identifier, password);
    if (error) {
      setErrorMsg(
        arabicAuthErrorMessage(error),
        identifier.includes('@') && isUnconfirmedEmailError(error) ? identifier : null,
      );
    }
  };

  const showResend = unconfirmedEmail !== null && unconfirmedEmail === emailOrUser.trim();
  const canResend = supabaseConfigured && showResend && !resendLoading && cooldown <= 0 && !loading && !resetLoading && !googleLoading;

  const handleResend = async () => {
    const email = emailOrUser.trim();
    if (!canResend || !email.includes('@')) return;

    setErrorMsg(null, email);
    setResendLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) throw error;
      setErrorMessage(null);
      setSuccessMsg('تم إرسال رابط تأكيد جديد. استخدم أحدث رسالة فقط؛ الروابط السابقة لم تعد تعمل، وتنتهي صلاحية الرابط الجديد بعد ساعة.');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setErrorMsg(arabicAuthErrorMessage(error), email);
    } finally {
      setResendLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!supabaseConfigured) { setErrorMsg(SUPABASE_NOT_CONFIGURED_MESSAGE); return; }
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const { error, cancelled } = await signInWithGoogle();
      if (cancelled) return;
      if (error) {
        setErrorMsg(arabicAuthErrorMessage(error));
      }
    } catch (error) {
      setErrorMsg(arabicAuthErrorMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={[styles.scrollContent, fontScale > 1 && styles.scrollContentLargeText]} keyboardShouldPersistTaps="handled">
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(100).springify().damping(15)}
          style={styles.headerContainer}
        >
          <View style={styles.logoCircle}>
            <Ionicons accessible={false} name="shield-checkmark" size={32} color={colors.primary} />
          </View>
          <Text style={styles.title}>أذكار المسلم</Text>
          <Text style={styles.subtitle}>وردك اليومي بهدوء — الحساب اختياري لحفظ تقدّمك سحابيًا</Text>
        </Animated.View>

        {/* البدء بلا حساب أولًا وبوضوح: الذكر قبل الحساب، لا سطر خجول في القاع */}
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(150).springify().damping(15)}>
          <Pressable
            style={({ pressed }) => [styles.btnGuest, pressed && { opacity: 0.9 }]}
            onPress={skip}
            disabled={loading || resetLoading}
            accessibilityRole="button"
            accessibilityLabel="ابدأ بدون حساب"
            accessibilityHint="يفتح التطبيق فورًا، وتُحفظ أذكارك على هذا الجهاز"
          >
            <Text style={styles.btnGuestText}>ابدأ بدون حساب</Text>
            <Ionicons accessible={false} name="arrow-back" size={20} color={colors.onAccent} />
          </Pressable>
          <Text style={styles.guestNote}>
            تُحفظ أذكارك وتقدّمك على هذا الجهاز، ويمكنك إنشاء حساب لاحقًا متى شئت.
          </Text>
          <Text style={styles.dividerText}>أو سجّل الدخول لحفظ تقدّمك سحابيًا</Text>
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(200).springify().damping(15)}
          style={[styles.formCard, glassStyles.glassPanelLg]}
        >
          {!supabaseConfigured && (
            <View style={styles.errorContainer}>
              <Ionicons accessible={false} name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorText}>{SUPABASE_NOT_CONFIGURED_MESSAGE}</Text>
            </View>
          )}
          {errorMsg && (
            <View style={styles.errorContainer}>
              <Ionicons accessible={false} name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}
          {successMsg && (
            <View style={[styles.errorContainer, styles.successContainer]}>
              <Ionicons accessible={false} name="checkmark-circle" size={18} color={colors.primary} />
              <Text style={[styles.errorText, styles.successText]}>{successMsg}</Text>
            </View>
          )}
          {showResend && (
            <Pressable
              style={[styles.forgotPasswordButton, !canResend && styles.disabledButton]}
              onPress={handleResend}
              disabled={!canResend}
              accessibilityRole="button"
            >
              {resendLoading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={styles.forgotPasswordText}>
                  {cooldown > 0
                    ? `إعادة إرسال الرابط (${toArabicDigits(cooldown)} ث)`
                    : 'إعادة إرسال رابط التأكيد'}
                </Text>
              )}
            </Pressable>
          )}

          {/* حقل اسم المستخدم أو البريد */}
          <Text style={styles.inputLabel}>البريد الإلكتروني أو اسم المستخدم</Text>
          <View style={styles.inputContainer}>
            <Ionicons accessible={false} name="mail-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="البريد أو اسم المستخدم"
              placeholderTextColor={colors.textSecondary}
              value={emailOrUser}
              onChangeText={setEmailOrUser}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              accessibilityLabel="البريد الإلكتروني أو اسم المستخدم"
            />
          </View>

          {/* حقل كلمة المرور */}
          <Text style={styles.inputLabel}>كلمة المرور</Text>
          <View style={styles.inputContainer}>
            <Ionicons accessible={false} name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="كلمة المرور"
              placeholderTextColor={colors.textSecondary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={secureText}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="كلمة المرور"
            />
            <Pressable
              onPress={() => setSecureText(!secureText)}
              style={styles.visibilityButton}
              accessibilityRole="button"
              accessibilityLabel={secureText ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
              accessibilityState={{ checked: !secureText }}
            >
              <Ionicons accessible={false}
                name={secureText ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={colors.textSecondary}
                style={styles.eyeIcon}
              />
            </Pressable>
          </View>

          <Pressable
            onPress={handleForgotPassword}
            disabled={!supabaseConfigured || resetLoading || loading || resendLoading}
            style={styles.forgotPasswordButton}
            accessibilityRole="button"
          >
            <Text style={styles.forgotPasswordText}>
              {resetLoading ? 'جارٍ إرسال الرابط…' : 'نسيت كلمة المرور؟'}
            </Text>
          </Pressable>

          {/* زر تسجيل الدخول */}
          <Pressable
            style={({ pressed }) => [
              styles.btnSubmit,
              pressed && { opacity: 0.9 },
              loading && { opacity: 0.7 },
            ]}
            onPress={handleLogin}
            disabled={!supabaseConfigured || loading || resendLoading}
            accessibilityRole="button"
            accessibilityState={{ disabled: !supabaseConfigured || loading || resendLoading }}
          >
            {loading ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.btnSubmitText}>تسجيل الدخول</Text>
            )}
          </Pressable>

          {/* زر إنشاء حساب */}
          <Pressable
            style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.8 }]}
            onPress={() => router.push('/auth/signup')}
            disabled={loading || resetLoading}
          >
            <Text style={styles.btnSecondaryText}>إنشاء حساب جديد</Text>
          </Pressable>
        </Animated.View>

        {/* فواصل وخيارات بديلة */}
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(300).springify().damping(15)}
          style={styles.actionsContainer}
        >
          {/* زر تسجيل الدخول بجوجل */}
          <Pressable
            style={({ pressed }) => [
              styles.btnGoogle,
              (loading || googleLoading) && styles.disabledButton,
              glassStyles.glassPanel,
              pressed && { backgroundColor: colors.surfaceHighlight },
            ]}
            onPress={handleGoogleSignIn}
            disabled={!supabaseConfigured || loading || resetLoading || googleLoading || resendLoading}
          >
            {googleLoading ? (
              <ActivityIndicator color={colors.secondary} />
            ) : (
              <>
                <Ionicons accessible={false} name="logo-google" size={18} color={colors.secondary} />
                <Text style={styles.btnGoogleText}>تسجيل سريع بحساب Google</Text>
              </>
            )}
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default LoginScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    justifyContent: 'center',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primarySurface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },

  scrollContentLargeText: {
    justifyContent: 'flex-start',
  },

  // ─── Form Card ──────────────────────────────────────────────
  formCard: {
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.dangerText,
    flex: 1,
    textAlign: 'auto',
  },
  successContainer: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.primaryBorder,
  },
  successText: {
    color: colors.primary,
  },
  inputLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: 'auto',
    marginBottom: spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.neutralSurface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    overflow: 'hidden',
    marginBottom: spacing.md,
    minHeight: 48,
  },
  inputIcon: {
    flexShrink: 0,
  },
  eyeIcon: {
    flexShrink: 0,
  },
  visibilityButton: {
    width: 48,
    height: 48,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: spacing.xs,
    color: colors.textPrimary,
    fontFamily: typography.fonts.ui,
    fontSize: 14,
    textAlign: 'auto',
  },
  btnSubmit: {
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
    shadowColor: colors.glowPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  btnSubmitText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.background,
  },
  forgotPasswordButton: {
    alignSelf: 'flex-start',
    marginTop: -spacing.sm,
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
  },
  forgotPasswordText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.primary,
    textAlign: 'auto',
  },
  disabledButton: {
    opacity: 0.6,
  },
  btnSecondary: {
    minHeight: 48,
    paddingVertical: spacing.xs,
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

  // ─── Actions ────────────────────────────────────────────────
  actionsContainer: {
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerText: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  btnGoogle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingVertical: spacing.xs,
    width: '100%',
    borderRadius: radius.md,
  },
  btnGoogleText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  btnGuest: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    marginBottom: spacing.sm,
  },
  btnGuestText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.onAccent,
  },
  guestNote: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
});
