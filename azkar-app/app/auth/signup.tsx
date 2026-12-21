import React, { useState } from 'react';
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
import { arabicAuthErrorMessage } from '@/utils/authCallback';
import { supabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from '@/utils/supabase';

const SignupScreen = () => {
  const { colors, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const signUp = useAuthStore((s) => s.signUp);
  const loading = useAuthStore((s) => s.loading);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secureText, setSecureText] = useState(true);

  const handleSignup = async () => {
    if (!supabaseConfigured) { setErrorMsg(SUPABASE_NOT_CONFIGURED_MESSAGE); return; }
    if (!username.trim() || !email.trim() || !password.trim()) {
      setErrorMsg('يرجى ملء جميع الحقول المطلوبة');
      return;
    }

    if (username.trim().length < 3) {
      setErrorMsg('اسم المستخدم يجب أن يكون ثلاثة أحرف على الأقل');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('كلمة المرور يجب أن لا تقل عن ستة أحرف');
      return;
    }

    setErrorMsg(null);
    const { error } = await signUp(email.trim(), password, username.trim());
    if (error) {
      setErrorMsg(arabicAuthErrorMessage(error));
    } else {
      // توجيه المستخدم لصفحة تأكيد البريد بعد التسجيل الناجح، مع تمرير
      // البريد حتى تعمل إعادة إرسال رابط التأكيد من تلك الشاشة.
      router.push({ pathname: '/auth/verify', params: { email: email.trim() } });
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
            <Ionicons accessible={false} name="person-add" size={32} color={colors.primary} />
          </View>
          <Text style={styles.title}>إنشاء حساب جديد</Text>
          <Text style={styles.subtitle}>انضم إلينا لمزامنة تقدمك في حفظ الأذكار</Text>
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

          {/* اسم المستخدم */}
          <Text style={styles.inputLabel}>اسم المستخدم</Text>
          <View style={styles.inputContainer}>
            <Ionicons accessible={false} name="person-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="اسم المستخدم"
              placeholderTextColor={colors.textSecondary}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="اسم المستخدم"
              accessibilityHint="ثلاثة أحرف على الأقل"
            />
          </View>
          <Text style={styles.fieldHint}>ثلاثة أحرف على الأقل</Text>

          {/* البريد الإلكتروني */}
          <Text style={styles.inputLabel}>البريد الإلكتروني</Text>
          <View style={styles.inputContainer}>
            <Ionicons accessible={false} name="mail-outline" size={18} color={colors.textSecondary} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="البريد الإلكتروني"
              placeholderTextColor={colors.textSecondary}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              accessibilityLabel="البريد الإلكتروني"
            />
          </View>

          {/* كلمة المرور */}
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
              accessibilityHint="ستة أحرف على الأقل"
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
          <Text style={styles.fieldHint}>ستة أحرف على الأقل</Text>

          {/* زر التسجيل */}
          <Pressable
            style={({ pressed }) => [
              styles.btnSubmit,
              pressed && { opacity: 0.9 },
              loading && { opacity: 0.7 },
            ]}
            onPress={handleSignup}
            disabled={!supabaseConfigured || loading}
            accessibilityRole="button"
            accessibilityState={{ disabled: !supabaseConfigured || loading }}
          >
            {loading ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.btnSubmitText}>إنشاء الحساب</Text>
            )}
          </Pressable>

          {/* زر العودة لتسجيل الدخول */}
          <Pressable
            style={({ pressed }) => [styles.btnSecondary, pressed && { opacity: 0.8 }]}
            onPress={() => router.back()}
          >
            <Text style={styles.btnSecondaryText}>لديك حساب بالفعل؟ تسجيل الدخول</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default SignupScreen;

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
  fieldHint: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'auto',
    writingDirection: 'rtl',
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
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
});
