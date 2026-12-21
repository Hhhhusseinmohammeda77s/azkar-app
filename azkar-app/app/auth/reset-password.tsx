import React, { useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { arabicAuthErrorMessage, sendFreshAuthLink } from '@/utils/authCallback';
import { supabase } from '@/utils/supabase';

export default function ResetPasswordScreen() {
  const { colors, glassStyles, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const { recovery } = useLocalSearchParams<{ recovery?: string }>();
  const isRecoveryRedirect = recovery === '1';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [needsFreshLink, setNeedsFreshLink] = useState(false);
  const [freshLinkSent, setFreshLinkSent] = useState(false);

  const handleSendFreshLink = async () => {
    if (resetSending) return;
    const email = resetEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage('أدخل بريدك الإلكتروني بصيغة صحيحة لإرسال رابط استعادة جديد.');
      return;
    }
    setResetSending(true);
    setMessage(null);
    setFreshLinkSent(false);
    try {
      const { error } = await sendFreshAuthLink(email, 'recovery');
      if (error) throw error;
      setFreshLinkSent(true);
      setMessage('تم إرسال رابط استعادة جديد. استخدم أحدث رسالة فقط؛ الروابط السابقة لم تعد تعمل، وتنتهي صلاحية الرابط الجديد بعد ساعة.');
    } catch (error) {
      setMessage(arabicAuthErrorMessage(error));
    } finally {
      setResetSending(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (!isRecoveryRedirect) {
      setMessage('افتح رابط إعادة تعيين كلمة المرور من بريدك الإلكتروني أولًا.');
      setNeedsFreshLink(true);
      return;
    }
    if (password.length < 6) {
      setMessage('كلمة المرور يجب أن لا تقل عن ستة أحرف');
      return;
    }
    if (password !== confirmation) {
      setMessage('كلمتا المرور غير متطابقتين');
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) {
        setMessage('انتهت جلسة إعادة التعيين. افتح رابطًا جديدًا من بريدك الإلكتروني.');
        setNeedsFreshLink(true);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSucceeded(true);
      setMessage('تم تغيير كلمة المرور بنجاح.');
    } catch (error) {
      setMessage(arabicAuthErrorMessage(error));
      if (error && typeof error === 'object' && 'code' in error) {
        const { code } = error as { code?: unknown };
        if (code === 'session_not_found' || code === 'session_expired' || code === 'otp_expired') {
          setNeedsFreshLink(true);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={[styles.scrollContent, fontScale > 1 && styles.scrollContentLargeText]} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, glassStyles.glassPanelLg]}>
          <Ionicons accessible={false} name="lock-open-outline" size={40} color={colors.primary} />
          <Text style={styles.title}>إعادة تعيين كلمة المرور</Text>
          <Text style={styles.description}>
            افتح هذه الشاشة من الرابط المرسل إلى بريدك، ثم اختر كلمة مرور جديدة.
          </Text>
          {message && <Text style={[styles.message, succeeded && styles.successMessage]}>{message}</Text>}
          {!succeeded && (
            <>
              <Text style={styles.label}>كلمة المرور الجديدة</Text>
              <TextInput
                style={styles.input}
                value={password}
                accessibilityLabel="كلمة المرور الجديدة"
                accessibilityHint="ستة أحرف على الأقل"
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="ستة أحرف على الأقل"
                placeholderTextColor={colors.textSecondary}
              />
              <Text style={styles.label}>تأكيد كلمة المرور</Text>
              <TextInput
                style={styles.input}
                value={confirmation}
                accessibilityLabel="تأكيد كلمة المرور الجديدة"
                onChangeText={setConfirmation}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="أعد كتابة كلمة المرور"
                placeholderTextColor={colors.textSecondary}
              />
              <Pressable
                style={styles.button}
                onPress={handleUpdatePassword}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="حفظ كلمة المرور الجديدة"
              >
                {loading ? <ActivityIndicator color={colors.background} /> : <Text style={styles.buttonText}>حفظ كلمة المرور</Text>}
              </Pressable>
              {needsFreshLink && (
                <>
                  <Text style={styles.label}>البريد الإلكتروني</Text>
                  <TextInput
                    style={styles.input}
                    value={resetEmail}
                    accessibilityLabel="البريد الإلكتروني لإرسال رابط استعادة جديد"
                    onChangeText={setResetEmail}
                    editable={!resetSending}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    placeholder="أدخل بريدك الإلكتروني"
                    placeholderTextColor={colors.textSecondary}
                  />
                  <Pressable
                    style={styles.button}
                    onPress={handleSendFreshLink}
                    disabled={resetSending}
                    accessibilityRole="button"
                    accessibilityLabel="إرسال رابط استعادة جديد"
                  >
                    {resetSending ? <ActivityIndicator color={colors.background} /> : <Text style={styles.buttonText}>إرسال رابط استعادة جديد</Text>}
                  </Pressable>
                </>
              )}
            </>
          )}
          <Pressable
            style={styles.backButton}
            onPress={() => router.replace('/auth/login')}
            disabled={loading}
            accessibilityRole="button"
          >
            <Text style={styles.backText}>العودة لتسجيل الدخول</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  scrollContentLargeText: {
    justifyContent: 'flex-start',
  },
  card: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  description: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'center',
    marginVertical: spacing.md,
  },
  message: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.dangerText,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  successMessage: { color: colors.primary },
  label: {
    alignSelf: 'stretch',
    fontFamily: typography.fonts.ui,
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
    padding: spacing.md,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
    marginBottom: spacing.md,
  },
  button: {
    alignSelf: 'stretch',
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.background,
  },
  backButton: { minHeight: 48, minWidth: 48, paddingHorizontal: spacing.md, justifyContent: 'center' },
  backText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
