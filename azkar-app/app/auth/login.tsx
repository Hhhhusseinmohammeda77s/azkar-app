import React, { useState, useCallback } from 'react';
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
import { AUTH_REDIRECT_URL } from '@/utils/authCallback';
import { supabase } from '@/utils/supabase';

const LoginScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const signIn = useAuthStore((s) => s.signIn);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const skip = useAuthStore((s) => s.skip);
  const loading = useAuthStore((s) => s.loading);

  const [emailOrUser, setEmailOrUser] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secureText, setSecureText] = useState(true);
  const [resetLoading, setResetLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleForgotPassword = async () => {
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
      setErrorMsg(error
        ? 'تعذر إرسال رابط إعادة التعيين. تحقق من الإنترنت وحاول مرة أخرى.'
        : 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch {
      setErrorMsg('تعذر إرسال رابط إعادة التعيين. تحقق من الإنترنت وحاول مرة أخرى.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!emailOrUser.trim() || !password.trim()) {
      setErrorMsg('يرجى ملء جميع الحقول المطلوبة');
      return;
    }

    setErrorMsg(null);
    const { error } = await signIn(emailOrUser.trim(), password);
    if (error) {
      if (error.message === 'Invalid login credentials') {
        setErrorMsg('بيانات الدخول غير صحيحة، يرجى التحقق من البريد وكلمة المرور');
      } else {
        setErrorMsg(error.message);
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const { error, cancelled } = await signInWithGoogle();
      if (cancelled) return;
      if (error) {
        setErrorMsg(
          /[؀-ۿ]/.test(error.message)
            ? error.message
            : 'تعذر تسجيل الدخول بجوجل. تحقق من الإنترنت وحاول مرة أخرى.',
        );
      }
    } catch {
      setErrorMsg('تعذر تسجيل الدخول بجوجل. تحقق من الإنترنت وحاول مرة أخرى.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Animated.View
          entering={FadeInDown.delay(100).springify().damping(15)}
          style={styles.headerContainer}
        >
          <View style={styles.logoCircle}>
            <Ionicons name="shield-checkmark" size={32} color={colors.primary} />
          </View>
          <Text style={styles.title}>تسجيل الدخول</Text>
          <Text style={styles.subtitle}>احفظ أذكارك وسلسلتك السحابية بأمان تام</Text>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(200).springify().damping(15)}
          style={[styles.formCard, glassStyles.glassPanelLg]}
        >
          {errorMsg && (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* حقل اسم المستخدم أو البريد */}
          <Text style={styles.inputLabel}>البريد الإلكتروني أو اسم المستخدم</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="mail-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="أدخل بريدك الإلكتروني أو اسم المستخدم"
              placeholderTextColor={colors.textSecondary}
              value={emailOrUser}
              onChangeText={setEmailOrUser}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
          </View>

          {/* حقل كلمة المرور */}
          <Text style={styles.inputLabel}>كلمة المرور</Text>
          <View style={styles.inputContainer}>
            <Pressable onPress={() => setSecureText(!secureText)} hitSlop={10}>
              <Ionicons
                name={secureText ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={colors.textSecondary}
                style={styles.eyeIcon}
              />
            </Pressable>
            <TextInput
              style={styles.input}
              placeholder="أدخل كلمة المرور الخاصة بك"
              placeholderTextColor={colors.textSecondary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={secureText}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
          </View>

          <Pressable
            onPress={handleForgotPassword}
            disabled={resetLoading || loading}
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
            disabled={loading}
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
          entering={FadeInDown.delay(300).springify().damping(15)}
          style={styles.actionsContainer}
        >
          <Text style={styles.dividerText}>أو</Text>

          {/* زر تسجيل الدخول بجوجل */}
          <Pressable
            style={({ pressed }) => [
              styles.btnGoogle,
              (loading || googleLoading) && styles.disabledButton,
              glassStyles.glassPanel,
              pressed && { backgroundColor: colors.surfaceHighlight },
            ]}
            onPress={handleGoogleSignIn}
            disabled={loading || resetLoading || googleLoading}
          >
            {googleLoading ? (
              <ActivityIndicator color={colors.secondary} />
            ) : (
              <>
                <Ionicons name="logo-google" size={18} color={colors.secondary} />
                <Text style={styles.btnGoogleText}>تسجيل سريع بحساب Google</Text>
              </>
            )}
          </Pressable>

          {/* زر التخطي */}
          <Pressable
            style={({ pressed }) => [
              styles.btnSkip,
              pressed && { opacity: 0.8 },
            ]}
            onPress={skip}
            disabled={loading || resetLoading}
          >
            <Text style={styles.btnSkipText}>تخطي، واستخدام التطبيق بدون حساب</Text>
            <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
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
    paddingTop: 40,
    paddingBottom: spacing.xl,
    justifyContent: 'center',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: spacing.xl,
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

  // ─── Form Card ──────────────────────────────────────────────
  formCard: {
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  errorContainer: {
    flexDirection: 'row-reverse',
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
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    height: 48,
  },
  inputIcon: {
    marginLeft: spacing.xs,
  },
  eyeIcon: {
    marginRight: spacing.xs,
  },
  input: {
    flex: 1,
    height: '100%',
    color: colors.textPrimary,
    fontFamily: typography.fonts.ui,
    fontSize: 14,
    textAlign: 'auto',
  },
  btnSubmit: {
    backgroundColor: colors.primary,
    height: 48,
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
    paddingVertical: spacing.sm,
  },
  forgotPasswordText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.primary,
    textAlign: 'auto',
  },
  disabledButton: {
    opacity: 0.6,
  },
  btnSecondary: {
    height: 48,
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
  },
  btnGoogle: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    width: '100%',
    borderRadius: radius.md,
  },
  btnGoogleText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  btnSkip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  btnSkipText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textSecondary,
  },
});
