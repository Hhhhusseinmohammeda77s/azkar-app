// app/dashboard.tsx
// لوحة التحليلات الأسبوعية والشهرية — إحصائيات السلسلة والتقدم
// تم تحسينها هندسياً لتفادي عمليات الفرز المكلفة وتقليل استهلاك موارد المعالج والذاكرة

import React, { useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withDelay,
  FadeInDown,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore, getTodayString, getDateNDaysAgo } from '@/store/useStreakStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { ProgressRing } from '@/components/ui/ProgressRing';

// ─── رسالة تحفيزية ───────────────────────────────────────────
const getMessage = (streak: number): string => {
  if (streak === 0) return 'ابدأ اليوم — كل يوم عظيم هو يوم أول 🌟';
  if (streak < 3) return 'بداية رائعة! واصل الاستمرار 💪';
  if (streak < 7) return 'أنت في المسار الصحيح! لا تتوقف 🔥';
  if (streak < 30) return 'ماشاء الله! أسبوع من الالتزام 🏆';
  if (streak < 100) return 'سبحان الله! شهر كامل من الذكر 🌙';
  return 'بارك الله فيك — أنت من المداومين على الذكر ✨';
};

// ─── اختصارات أيام الأسبوع العربية ──────────────────────────────
const getArabicDayAbbreviation = (dayLabel: string): string => {
  switch (dayLabel) {
    case 'الأحد': return 'ح';
    case 'الإثنين': return 'ن';
    case 'الثلاثاء': return 'ث';
    case 'الأربعاء': return 'ر';
    case 'الخميس': return 'خ';
    case 'الجمعة': return 'ج';
    case 'السبت': return 'س';
    default: return dayLabel.charAt(0);
  }
};

// ─── Animated Progress Bar ────────────────────────────────────
const AnimatedProgressBar = ({
  percentage,
  color,
  delay = 0,
}: {
  percentage: number;
  color?: string;
  delay?: number;
}) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createBarStyles);
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withDelay(delay, withSpring(percentage, { damping: 15 }));
  }, [percentage, delay, width]);

  const animStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
  }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, { backgroundColor: color ?? colors.primary }, animStyle]} />
    </View>
  );
};

const createBarStyles = (colors: Colors) => StyleSheet.create({
  track: {
    flex: 1,
    height: 8,
    backgroundColor: colors.surfaceHighlight,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginHorizontal: spacing.sm,
  },
  fill: {
    height: '100%',
    borderRadius: radius.full,
  },
});

// ─── Dashboard Screen ─────────────────────────────────────────
const DashboardScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const openWeeklyStats = useCallback(() => router.push('/weekly-stats'), [router]);
  const lastResetDate = useTasbeehStore((s) => s.lastResetDate);
  const currentStreak = useStreakStore((s) => s.currentStreak);
  const longestStreak = useStreakStore((s) => s.longestStreak);
  const totalAthkarCount = useStreakStore((s) => s.totalAthkarCount);
  const completionHistory = useStreakStore((s) => s.completionHistory);
  const getWeeklyData = useStreakStore((s) => s.getWeeklyData);
  const getMonthlyCompletionRate = useStreakStore((s) => s.getMonthlyCompletionRate);

  // حساب البيانات الأسبوعية والشهرية مع كاش التغييرات
  const weeklyData = useMemo(() => getWeeklyData(), [completionHistory, getWeeklyData, lastResetDate]);
  const monthlyCompletionRate = useMemo(() => getMonthlyCompletionRate(), [completionHistory, getMonthlyCompletionRate, lastResetDate]);

  // خوارزمية O(30) سريعة لتفادي الفرز والتقطيع
  const categoryBreakdown = useMemo(() => {
    let morningDays = 0;
    let eveningDays = 0;
    let sleepDays = 0;
    let recordedDays = 0;

    for (let i = 0; i < 30; i++) {
      const date = getDateNDaysAgo(i);
      const day = completionHistory[date];
      if (day) {
        recordedDays++;
        if (day.morning) morningDays++;
        if (day.evening) eveningDays++;
        if (day.sleep) sleepDays++;
      }
    }

    const total = recordedDays || 30;
    return {
      morning: { count: morningDays, total, percent: Math.round((morningDays / total) * 100) },
      evening: { count: eveningDays, total, percent: Math.round((eveningDays / total) * 100) },
      sleep: { count: sleepDays, total, percent: Math.round((sleepDays / total) * 100) },
    };
  }, [completionHistory, lastResetDate]);

  const today = getTodayString();
  const motivationalMessage = useMemo(() => getMessage(currentStreak), [currentStreak]);

  // شارة الالتزام بناءً على النسبة المئوية
  const badgeInfo = useMemo(() => {
    if (monthlyCompletionRate >= 80) {
      return { text: '🏆 ملتزم ممتاز', color: colors.secondarySurfaceStrong, textColor: colors.secondary };
    }
    if (monthlyCompletionRate >= 50) {
      return { text: '✨ مداوم نشط', color: colors.primarySurfaceStrong, textColor: colors.primary };
    }
    if (monthlyCompletionRate >= 20) {
      return { text: '🌱 خطوة بخطوة', color: colors.mutedSurface, textColor: colors.textSecondary };
    }
    return { text: '🌟 ابدأ رحلتك', color: colors.textPrimarySurface, textColor: colors.textPrimary };
  }, [monthlyCompletionRate, colors]);

  // تنسيق الأرقام الكبيرة
  const formatNumber = (n: number): string => {
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return n.toString();
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ═══ العنوان الرئيسي ═══ */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>تحليلات الالتزام</Text>
          <Text style={styles.headerSubtitle}>تابع نمو وردك ومحافظتك على الأذكار</Text>
        </View>

        {/* ═══ SECTION 1 — HERO CARD (MONTHLY RATE) ═══ */}
        <Animated.View
          entering={FadeInDown.delay(100).springify().damping(15)}
          style={[styles.heroCard, glassStyles.glassPanelLg]}
        >
          <View style={styles.heroContent}>
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroLabel}>معدل الالتزام الشهري</Text>
              <Text style={styles.heroDesc}>
                نسبة إتمامك للورد اليومي (أذكار الصباح والمساء معاً) خلال آخر 30 يوماً.
              </Text>
              <View style={styles.badgeContainer}>
                <View style={[styles.badge, { backgroundColor: badgeInfo.color }]}>
                  <Text style={[styles.badgeText, { color: badgeInfo.textColor }]}>{badgeInfo.text}</Text>
                </View>
              </View>
            </View>
            <View style={styles.heroRingContainer}>
              <ProgressRing
                progress={monthlyCompletionRate / 100}
                size={85}
                strokeWidth={7}
                showPercentage={true}
              />
            </View>
          </View>
        </Animated.View>

        {/* ═══ SECTION 2 — LIFETIME STATS ═══ */}
        <Animated.View
          entering={FadeInDown.delay(200).springify().damping(15)}
          style={styles.statsRow}
        >
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <View style={[styles.statIconCircle, { backgroundColor: colors.secondarySurface }]}>
              <Ionicons name="flame" size={20} color={colors.secondary} />
            </View>
            <Text style={styles.statNumber}>{currentStreak}</Text>
            <Text style={styles.statLabel}>السلسلة الحالية</Text>
          </View>
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <View style={[styles.statIconCircle, { backgroundColor: colors.secondarySurface }]}>
              <Ionicons name="trophy" size={20} color={colors.secondary} />
            </View>
            <Text style={styles.statNumber}>{longestStreak}</Text>
            <Text style={styles.statLabel}>أطول سلسلة</Text>
          </View>
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <View style={[styles.statIconCircle, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name="sparkles" size={20} color={colors.primary} />
            </View>
            <Text style={styles.statNumber}>{formatNumber(totalAthkarCount)}</Text>
            <Text style={styles.statLabel}>إجمالي الأذكار</Text>
          </View>
        </Animated.View>

        {/* ═══ SECTION 3 — LAST 7 DAYS CAPSULES ═══ */}
        <Animated.View
          entering={FadeInDown.delay(300).springify().damping(15)}
          style={[styles.sectionCard, glassStyles.glassPanelLg]}
        >
          <Text style={styles.sectionTitle}>نشاط آخر 7 أيام</Text>
          <View style={styles.weekCapsuleRow}>
            {weeklyData.map((day) => {
              const isToday = day.date === today;
              return (
                <View
                  key={day.date}
                  style={[
                    styles.weekCapsule,
                    day.completed ? styles.weekCapsuleCompleted : styles.weekCapsuleEmpty,
                    isToday && styles.weekCapsuleToday,
                  ]}
                >
                  <View style={styles.weekCapsuleTop}>
                    {day.completed ? (
                      <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
                    ) : (
                      <View style={styles.weekCapsuleDot} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.weekCapsuleLabel,
                      day.completed && styles.weekCapsuleLabelCompleted,
                      isToday && styles.weekCapsuleLabelToday,
                    ]}
                  >
                    {getArabicDayAbbreviation(day.dayLabel)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Animated.View>

        {/* ═══ WEEKLY STATISTICS ENTRY ═══ */}
        <Pressable
          onPress={openWeeklyStats}
          accessibilityRole="button"
          accessibilityLabel="عرض الإحصاءات الأسبوعية"
          style={({ pressed }) => [
            styles.weeklyStatsCard,
            glassStyles.glassPanel,
            pressed && styles.weeklyStatsCardPressed,
          ]}
        >
          <View style={styles.weeklyStatsIcon}>
            <Ionicons name="bar-chart-outline" size={26} color={colors.primary} />
          </View>
          <View style={styles.weeklyStatsTextContainer}>
            <Text style={styles.weeklyStatsTitle}>الإحصاءات الأسبوعية</Text>
            <Text style={styles.weeklyStatsSubtitle}>
              رسم يومي، أفضل يوم، ومقارنة بالأسبوع السابق
            </Text>
          </View>
          <Ionicons name="chevron-back" size={22} color={colors.textSecondary} />
        </Pressable>

        {/* ═══ SECTION 4 — CATEGORY BREAKDOWN ═══ */}
        <Animated.View
          entering={FadeInDown.delay(400).springify().damping(15)}
          style={[styles.sectionCard, glassStyles.glassPanelLg]}
        >
          <Text style={styles.sectionTitle}>تفاصيل الفئات (آخر 30 يوم)</Text>

          {/* أذكار الصباح */}
          <View style={styles.breakdownItem}>
            <View style={styles.breakdownHeader}>
              <View style={styles.breakdownTitleRow}>
                <Ionicons name="sunny" size={18} color={colors.primary} style={styles.breakdownIcon} />
                <Text style={styles.breakdownLabel}>أذكار الصباح</Text>
              </View>
              <Text style={styles.breakdownCount}>
                {categoryBreakdown.morning.count} / {categoryBreakdown.morning.total} يوم
              </Text>
            </View>
            <View style={styles.progressRow}>
              <Text style={styles.breakdownPercent}>{categoryBreakdown.morning.percent}%</Text>
              <AnimatedProgressBar percentage={categoryBreakdown.morning.percent} color={colors.primary} delay={50} />
            </View>
          </View>

          {/* أذكار المساء */}
          <View style={styles.breakdownItem}>
            <View style={styles.breakdownHeader}>
              <View style={styles.breakdownTitleRow}>
                <Ionicons name="moon" size={18} color={colors.secondary} style={styles.breakdownIcon} />
                <Text style={styles.breakdownLabel}>أذكار المساء</Text>
              </View>
              <Text style={styles.breakdownCount}>
                {categoryBreakdown.evening.count} / {categoryBreakdown.evening.total} يوم
              </Text>
            </View>
            <View style={styles.progressRow}>
              <Text style={styles.breakdownPercent}>{categoryBreakdown.evening.percent}%</Text>
              <AnimatedProgressBar percentage={categoryBreakdown.evening.percent} color={colors.secondary} delay={200} />
            </View>
          </View>

          {/* أذكار النوم */}
          <View style={styles.breakdownItem}>
            <View style={styles.breakdownHeader}>
              <View style={styles.breakdownTitleRow}>
                <Ionicons name="bed" size={18} color={colors.success} style={styles.breakdownIcon} />
                <Text style={styles.breakdownLabel}>أذكار النوم</Text>
              </View>
              <Text style={styles.breakdownCount}>
                {categoryBreakdown.sleep.count} / {categoryBreakdown.sleep.total} يوم
              </Text>
            </View>
            <View style={styles.progressRow}>
              <Text style={styles.breakdownPercent}>{categoryBreakdown.sleep.percent}%</Text>
              <AnimatedProgressBar percentage={categoryBreakdown.sleep.percent} color={colors.success} delay={350} />
            </View>
          </View>
        </Animated.View>

        {/* ═══ SECTION 5 — MOTIVATIONAL MESSAGE ═══ */}
        <Animated.View
          entering={FadeInDown.delay(500).springify().damping(15)}
          style={[styles.motivationCard, glassStyles.glassPanelLg]}
        >
          <Ionicons name="heart" size={24} color={colors.secondary} style={styles.motivationIcon} />
          <Text style={styles.motivationText}>{motivationalMessage}</Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default DashboardScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  header: {
    marginBottom: spacing.lg,
    alignItems: 'flex-end',
  },
  headerTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  headerSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: 4,
  },

  // ─── Hero Card ──────────────────────────────────────────────
  heroCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  heroContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heroTextContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  heroLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'right',
    marginBottom: 4,
  },
  heroDesc: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  badgeContainer: {
    flexDirection: 'row-reverse',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  badgeText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 11,
  },
  heroRingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ─── Stats Row ──────────────────────────────────────────────
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statNumber: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
  },
  statLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },

  // ─── Weekly Statistics Entry ─────────────────────────────────
  weeklyStatsCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  weeklyStatsCardPressed: {
    backgroundColor: colors.surfaceHighlight,
  },
  weeklyStatsIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHighlight,
  },
  weeklyStatsTextContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  weeklyStatsTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  weeklyStatsSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: spacing.xs,
  },

  // ─── Section Cards ──────────────────────────────────────────
  sectionCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'right',
    marginBottom: spacing.md,
  },

  // ─── Week Capsule Row ───────────────────────────────────────
  weekCapsuleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weekCapsule: {
    flex: 1,
    height: 64,
    marginHorizontal: 3,
    borderRadius: radius.md,
    borderWidth: 1.5,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  weekCapsuleCompleted: {
    backgroundColor: colors.primarySurfaceSoft,
    borderColor: colors.primary,
  },
  weekCapsuleEmpty: {
    backgroundColor: colors.neutralSurfaceSoft,
    borderColor: colors.surfaceBorder,
  },
  weekCapsuleToday: {
    borderColor: colors.secondary,
  },
  weekCapsuleTop: {
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekCapsuleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceHighlight,
  },
  weekCapsuleLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.textSecondary,
  },
  weekCapsuleLabelCompleted: {
    color: colors.primary,
    fontFamily: typography.fonts.uiBold,
  },
  weekCapsuleLabelToday: {
    color: colors.secondary,
    fontFamily: typography.fonts.uiBold,
  },

  // ─── Breakdown ──────────────────────────────────────────────
  breakdownItem: {
    marginBottom: spacing.md,
  },
  breakdownHeader: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  breakdownTitleRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  breakdownIcon: {
    marginLeft: 2,
  },
  breakdownLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    color: colors.textPrimary,
  },
  breakdownCount: {
    fontFamily: typography.fonts.ui,
    fontSize: 11,
    color: colors.textSecondary,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  breakdownPercent: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 12,
    color: colors.textPrimary,
    width: 32,
    textAlign: 'left',
  },

  // ─── Motivation ─────────────────────────────────────────────
  motivationCard: {
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.secondarySoftBorder,
  },
  motivationIcon: {
    marginBottom: spacing.xs,
  },
  motivationText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
