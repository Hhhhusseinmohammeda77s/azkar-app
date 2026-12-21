import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useAuthStore } from '@/store/useAuthStore';
import { supabase } from '@/utils/supabase';
import { AUTH_REDIRECT_URL, arabicAuthErrorMessage } from '@/utils/authCallback';
import { toArabicDigits } from '@/utils/arabicNumbers';

const RESEND_COOLDOWN_SECONDS = 60;

const VerifyScreen = () => {
  const { colors, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const session = useAuthStore((s) => s.session);

  const [resendLoading, setResendLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [resendFailed, setResendFailed] = useState(false);

  // إذا وصلت الجلسة (مثلاً بعد تأكيد الرابط من البريد)، ننتقل للرئيسية.
  useEffect(() => {
    if (session) router.replace('/');
  }, [session, router]);

  // عدّاد تنازلي لفترة الانتظار بين محاولات إعادة الإرسال.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async () => {
    const targetEmail = (email ?? '').trim();
    if (!targetEmail.includes('@')) {
      setResendFailed(true);
      setResendMsg('لا يوجد بريد لإعادة الإرسال إليه. ارجع لشاشة إنشاء الحساب وسجّل من جديد.');
      return;
    }
    setResendLoading(true);
    setResendFailed(false);
    setResendMsg(null);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) throw error;
      setResendMsg('تم إرسال رابط تأكيد جديد. استخدم أحدث رسالة فقط؛ الروابط السابقة لم تعد تعمل، وتنتهي صلاحية الرابط الجديد بعد ساعة.');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setResendFailed(true);
      setResendMsg(arabicAuthErrorMessage(error));
    } finally {
      setResendLoading(false);
    }
  };

  const canResend = (email ?? '').trim().includes('@') && !resendLoading && cooldown <= 0;

  return (
    <ScrollView contentContainerStyle={[styles.scrollContent, fontScale > 1 && styles.scrollContentLargeText]}>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(100).springify().damping(15)}
        style={styles.container}
      >
        <View style={[styles.card, glassStyles.glassPanelLg]}>
          <View style={styles.iconCircle}>
            <Ionicons accessible={false} name="mail-open-outline" size={48} color={colors.secondary} />
          </View>

          <Text style={styles.title}>تأكيد البريد الإلكتروني</Text>

          <Text style={styles.desc}>
            لقد أرسلنا رابط تأكيد إلى بريدك الإلكتروني
            {email ? ` (${email})` : ''}. يرجى مراجعة صندوق الوارد الخاص بك والضغط على الرابط لتفعيل حسابك.
          </Text>

          <View style={styles.noteBox}>
            <Ionicons accessible={false} name="information-circle-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.noteText}>
              إذا لم تجد الرسالة في صندوق الوارد، يرجى التحقق من مجلد الرسائل غير المرغوب فيها (Spam).
            </Text>
          </View>

          {resendMsg && (
            <Text style={[styles.resendMsg, resendFailed && styles.resendError]}>{resendMsg}</Text>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.btnResend,
              pressed && { opacity: 0.9 },
              !canResend && styles.disabledButton,
            ]}
            onPress={handleResend}
            disabled={!canResend}
          >
            {resendLoading ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.btnSubmitText}>
                {cooldown > 0
                  ? `إعادة إرسال الرابط (${toArabicDigits(cooldown)} ث)`
                  : 'إعادة إرسال رابط التأكيد'}
              </Text>
            )}
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.btnBack,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => router.replace('/auth/login')}
          >
            <Text style={[styles.btnSubmitText, styles.btnBackText]}>العودة لتسجيل الدخول</Text>
          </Pressable>
        </View>
      </Animated.View>
    </ScrollView>
  );
};

export default VerifyScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  scrollContentLargeText: {
    justifyContent: 'flex-start',
    paddingVertical: spacing.lg,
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
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.neutralSurfaceSoft,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  noteText: {
    fontFamily: typography.fonts.ui,
    fontSize: 11,
    color: colors.textSecondary,
    flex: 1,
    textAlign: 'auto',
    lineHeight: 16,
  },
  resendMsg: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.primary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  resendError: {
    color: colors.dangerText,
  },
  btnResend: {
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingVertical: spacing.xs,
    width: '100%',
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  disabledButton: {
    opacity: 0.6,
  },
  btnBack: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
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
  btnBackText: {
    color: colors.textSecondary,
  },
});
