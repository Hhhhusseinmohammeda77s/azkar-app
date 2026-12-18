// components/ui/CategoryCard.tsx
// بطاقة الفئة في قائمة المجموعة

import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getTodayDateString, getMergedAthkar } from '@/utils/athkarHelpers';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { pluralize } from '@/utils/pluralize';
import { usePreferenceStore } from '@/store/usePreferenceStore';

interface CategoryCardProps {
  category: string;
  groupColor: string;
}

export const CategoryCard: React.FC<CategoryCardProps> = React.memo(
  ({ category, groupColor }) => {
    const { colors, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const router = useRouter();
    const dailyProgress = useTasbeehStore((state) => state.dailyProgress);
    const lastResetDate = useTasbeehStore((state) => state.lastResetDate);
    const incrementVisit = useTasbeehStore((state) => state.incrementVisit);
    const checkAndResetIfNewDay = useTasbeehStore((state) => state.checkAndResetIfNewDay);
    const resetCategoryProgress = useTasbeehStore((state) => state.resetCategoryProgress);
    const categoryVisits = useTasbeehStore((state) => state.categoryVisits);
    const visits = categoryVisits[category] || 0;

    const customAthkar = useCustomZekrStore((s) => s.customAthkar);
    const editedAthkar = useCustomZekrStore((s) => s.editedAthkar);
    const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);
    const customOrder = usePreferenceStore((state) => state.customOrders[category]);

    const [resumeModalVisible, setResumeModalVisible] = useState(false);

    const mergedAthkarList = useMemo(
      () => getMergedAthkar(category, dailyProgress, { customAthkar, editedAthkar, deletedAthkar }),
      [category, dailyProgress, customAthkar, editedAthkar, deletedAthkar, customOrder]
    );

    const athkarCount = useMemo(() => mergedAthkarList.length, [mergedAthkarList]);

    const hasIncompleteSession = useMemo(() => {
      if (mergedAthkarList.length === 0) return false;
      const hasStarted = mergedAthkarList.some((z) => z.currentCount > 0);
      const isCompleted = mergedAthkarList.every((z) => z.isCompleted);
      return hasStarted && !isCompleted;
    }, [mergedAthkarList]);

    const isCompleted = useMemo(() => {
      return mergedAthkarList.length > 0 && mergedAthkarList.every((z) => z.isCompleted);
    }, [mergedAthkarList]);

    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    const handlePressIn = useCallback(() => {
      scale.value = withSpring(0.97, { damping: 15 });
    }, [scale]);

    const handlePressOut = useCallback(() => {
      scale.value = withSpring(1, { damping: 15 });
    }, [scale]);

    const navigateToCategory = useCallback((highlight?: string) => {
      incrementVisit(category);
      router.push({
        pathname: `/athkar/${encodeURIComponent(category)}`,
        ...(highlight ? { params: { highlight } } : {}),
      });
    }, [category, router, incrementVisit]);

    const handlePress = useCallback(() => {
      checkAndResetIfNewDay();
      const today = getTodayDateString();
      // إذا فيه تقدم جزئي اليوم — اعرض Modal قبل الدخول
      if (lastResetDate === today && hasIncompleteSession) {
        setResumeModalVisible(true);
      } else {
        navigateToCategory();
      }
    }, [checkAndResetIfNewDay, lastResetDate, hasIncompleteSession, navigateToCategory]);

    const handleResume = useCallback(() => {
      setResumeModalVisible(false);
      navigateToCategory(mergedAthkarList.find((zekr) => !zekr.isCompleted)?.id);
    }, [navigateToCategory, mergedAthkarList]);

    const handleRestart = useCallback(() => {
      setResumeModalVisible(false);
      resetCategoryProgress(category);
      navigateToCategory();
    }, [category, resetCategoryProgress, navigateToCategory]);

    return (
      <>
        <Animated.View style={[styles.cardContainer, animatedStyle]}>
          <Pressable
            onPress={handlePress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            style={({ pressed }) => [
              styles.card,
              glassStyles.glassPanel,
              pressed && { opacity: 0.85 },
              isCompleted && styles.cardCompleted,
              // E27: groupColor is the group's accent color (approved in groups.ts)
              { borderStartWidth: 3, borderStartColor: groupColor },
            ]}
            accessible={true}
            accessibilityLabel={`${category}، ${pluralize(athkarCount, {
              one: 'ذكر',
              two: 'ذكران',
              few: 'أذكار',
              many: 'ذكرًا',
            })}${isCompleted ? '، مكتمل' : hasIncompleteSession ? '، جلسة غير مكتملة' : ''}`}
            accessibilityRole="button"
          >
            <View style={styles.textContainer}>
              <Text style={styles.title}>
                {category}
              </Text>
              <View style={styles.subtitleRow}>
                <Text style={styles.subtitle}>
                  {pluralize(athkarCount, {
                    one: 'ذكر',
                    two: 'ذكران',
                    few: 'أذكار',
                    many: 'ذكرًا',
                  })}
                </Text>
                {visits > 0 && (
                  <Text style={[styles.subtitle, { fontSize: typography.sizes.xs }]}>
                    • عدد الزيارات: {visits}
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.leftSection}>
              <Ionicons accessible={false}
                name="chevron-back-outline"
                size={20}
                color={colors.textSecondary}
              />
            </View>
          </Pressable>
        </Animated.View>

        {/* ─── Resume Session Modal — يظهر قبل الدخول، بدون click-through ─── */}
        <Modal
          visible={resumeModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setResumeModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <ScrollView contentContainerStyle={styles.resumeModalScroll}>
              <View style={styles.resumeModalContainer}>
                <Text style={styles.resumeModalTitle}>جلسة غير مكتملة</Text>
                <Text style={styles.resumeModalText}>
                  وجدنا جلسة غير مكتملة لـ "{category}"، هل ترغب في الاستمرار؟
                </Text>
                <View style={styles.resumeModalButtons}>
                  <Pressable
                    style={[styles.resumeModalButton, styles.resumeModalButtonCancel]}
                    onPress={handleRestart}
                    accessibilityRole="button"
                    accessibilityLabel="ابدأ من جديد مع حذف تقدم هذه الجلسة"
                  >
                    <Text style={styles.resumeModalButtonTextCancel}>لا، ابدأ من جديد</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.resumeModalButton, styles.resumeModalButtonConfirm]}
                    onPress={handleResume}
                    accessibilityRole="button"
                    accessibilityLabel={`متابعة الجلسة غير المكتملة في ${category}`}
                  >
                    <Text style={styles.resumeModalButtonText}>نعم، استمر</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </Modal>
      </>
    );
  }
);

CategoryCard.displayName = 'CategoryCard';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  cardContainer: {
    marginBottom: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    overflow: 'hidden',
  },
  cardCompleted: {
    borderStartWidth: 3,
    borderStartColor: colors.primary,
  },
  textContainer: {
    flex: 1,
    flexShrink: 1,
    marginEnd: spacing.md,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
    marginBottom: spacing.xs,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: 4,
  },
  subtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  leftSection: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  // ─── Resume Modal ────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
  },
  resumeModalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  resumeModalContainer: {
    backgroundColor: colors.dialogBackground,
    padding: spacing.xl,
    borderRadius: radius.xl,
    width: '85%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceHighlight,
  },
  resumeModalTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  resumeModalText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
  },
  resumeModalButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    width: '100%',
  },
  resumeModalButton: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  resumeModalButtonCancel: {
    backgroundColor: colors.transparent,
    borderWidth: 1,
    borderColor: colors.textSecondary,
  },
  resumeModalButtonConfirm: {
    backgroundColor: colors.primary,
  },
  resumeModalButtonText: {
    fontFamily: typography.fonts.uiBold,
    color: colors.onAccent,
    fontSize: typography.sizes.base,
  },
  resumeModalButtonTextCancel: {
    fontFamily: typography.fonts.uiBold,
    color: colors.textSecondary,
    fontSize: typography.sizes.base,
  },
});
