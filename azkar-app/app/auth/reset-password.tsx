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
import { arabicAuthErrorMessage } from '@/utils/authCallback';
import { supabase } from '@/utils/supabase';

export default function ResetPasswordScreen() {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const { recovery } = useLocalSearchParams<{ recovery?: string }>();
  const isRecoveryRedirect = recovery === '1';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);

  const handleUpdatePassword = async () => {
    if (!isRecoveryRedirect) {
      setMessage('افتح رابط إعادة تعيين كلمة المرور من بريدك الإلكتروني أولًا.');
      return;
    }
    if (password.length < 6) {
      setMessage('كلمة المرور يجب أن لا تقل عن 6 أحرف');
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
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSucceeded(true);
      setMessage('تم تغيير كلمة المرور بنجاح.');
    } catch (error) {
      setMessage(arabicAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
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
                placeholder="6 أحرف على الأقل"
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
              >
                {loading ? <ActivityIndicator color={colors.background} /> : <Text style={styles.buttonText}>حفظ كلمة المرور</Text>}
              </Pressable>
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
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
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
