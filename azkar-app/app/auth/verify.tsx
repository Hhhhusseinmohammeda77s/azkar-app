import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

const VerifyScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Animated.View
        entering={FadeInDown.delay(100).springify().damping(15)}
        style={styles.container}
      >
        <View style={[styles.card, glassStyles.glassPanelLg]}>
          <View style={styles.iconCircle}>
            <Ionicons name="mail-open-outline" size={48} color={colors.secondary} />
          </View>

          <Text style={styles.title}>تأكيد البريد الإلكتروني</Text>
          
          <Text style={styles.desc}>
            لقد أرسلنا رابط تأكيد إلى بريدك الإلكتروني. يرجى مراجعة صندوق الوارد الخاص بك والضغط على الرابط لتفعيل حسابك.
          </Text>

          <View style={styles.noteBox}>
            <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.noteText}>
              إذا لم تجد الرسالة في صندوق الوارد، يرجى التحقق من مجلد الرسائل غير المرغوب فيها (Spam).
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.btnSubmit,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => router.replace('/auth/login')}
          >
            <Text style={styles.btnSubmitText}>العودة لتسجيل الدخول</Text>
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
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.neutralSurfaceSoft,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  noteText: {
    fontFamily: typography.fonts.ui,
    fontSize: 11,
    color: colors.textSecondary,
    flex: 1,
    textAlign: 'right',
    lineHeight: 16,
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
});
