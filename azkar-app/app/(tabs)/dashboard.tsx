// app/dashboard.tsx
// أرقام المواظبة مع مقامات محددة، والصباح والمساء منفصلان دائمًا.

import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { getCurrentMoment, useMomentClock } from '@/utils/moments';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useToast } from '@/components/ui/Toast';
import { pluralize } from '@/utils/pluralize';

const DAY_ABBREVIATIONS: Record<string, string> = {
  'الأحد': 'ح',
  'الإثنين': 'ن',
  'الثلاثاء': 'ث',
  'الأربعاء': 'ر',
  'الخميس': 'خ',
  'الجمعة': 'ج',
  'السبت': 'س',
};

const dayForms = { one: 'يوم', two: 'يومان', few: 'أيام', many: 'يومًا' };

const getStreakMessage = (streak: number): string => {
  if (streak === 0) return 'ابدأ بورد اليوم، وخطوة واحدة تكفي للبداية.';
  if (streak < 7) return `سلسلتك ${pluralize(streak, dayForms)} — واصل بهدوء.`;
  if (streak < 30) return `سلسلتك ${pluralize(streak, dayForms)} — ثبات جميل.`;
  return `سلسلتك ${pluralize(streak, dayForms)} — استمر بما يناسبك.`;
};

const DashboardScreen = () => {
  const { colors, glassStyles, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const { showToast } = useToast();
  const now = useMomentClock();
  const [today, setToday] = useState(getTodayString);
  useFocusEffect(useCallback(() => {
    setToday(getTodayString());
  }, [now]));
  const openWeeklyStats = useCallback(() => router.push('/weekly-stats'), [router]);
  // BH2-09: the empty-state CTA used to always open the morning ward, even
  // in the evening or at night. Open the current moment's ward instead;
  // 'day' falls back to morning, mirroring the Now screen's daytime catch-up.
  const startWard = useCallback(() => {
    const moment = getCurrentMoment();
    const category = moment === 'evening'
      ? 'أذكار المساء'
      : moment === 'night'
        ? 'أذكار النوم'
        : 'أذكار الصباح';
    router.push(`/athkar/${category}`);
  }, [router]);
  const currentStreak = useStreakStore((state) => state.currentStreak);
  const longestStreak = useStreakStore((state) => state.longestStreak);
  const totalAthkarCount = useStreakStore((state) => state.totalAthkarCount);
  const completionHistory = useStreakStore((state) => state.completionHistory);
  const firstUseDate = useStreakStore((state) => state.firstUseDate);
  const graceUsedDates = useStreakStore((state) => state.graceUsedDates);
  const repairedYesterdayDates = useStreakStore((state) => state.repairedYesterdayDates);
  const getWeeklyData = useStreakStore((state) => state.getWeeklyData);
  const getMonthlyStats = useStreakStore((state) => state.getMonthlyStats);
  const getStreakStrength = useStreakStore((state) => state.getStreakStrength);
  const getGraceStatus = useStreakStore((state) => state.getGraceStatus);
  const getYesterdayRepairStatus = useStreakStore((state) => state.getYesterdayRepairStatus);
  const repairYesterday = useStreakStore((state) => state.repairYesterday);

  const weeklyData = useMemo(() => getWeeklyData(), [completionHistory, getWeeklyData, today]);
  const monthly = useMemo(
    () => getMonthlyStats(),
    [completionHistory, firstUseDate, getMonthlyStats, today],
  );
  const strength = useMemo(() => getStreakStrength(), [completionHistory, getStreakStrength, today]);
  const grace = useMemo(() => getGraceStatus(), [graceUsedDates, getGraceStatus, today]);
  const repair = useMemo(
    () => getYesterdayRepairStatus(),
    [completionHistory, firstUseDate, repairedYesterdayDates, getYesterdayRepairStatus, today],
  );
  const hasHistory = Object.values(completionHistory).some(
    (day) => day.morning || day.evening || day.sleep,
  );

  const categoryBreakdown = useMemo(() => {
    const counts = { morning: 0, evening: 0, sleep: 0 };
    for (let i = 0; i < monthly.elapsedDays; i++) {
      const date = new Date();
      date.setHours(12, 0, 0, 0);
      date.setDate(date.getDate() - i);
      const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const record = completionHistory[dateString];
      if (record?.morning) counts.morning++;
      if (record?.evening) counts.evening++;
      if (record?.sleep) counts.sleep++;
    }
    return counts;
  }, [completionHistory, monthly.elapsedDays]);

  const handleRepair = useCallback(() => {
    if (repairYesterday()) {
      showToast({ message: 'سُجل الأمس يومًا مكتملًا.', variant: 'success' });
    } else {
      showToast({ message: 'تعذر إصلاح الأمس؛ راجع السبب الموضح.', variant: 'error' });
    }
  }, [repairYesterday, showToast]);

  if (!hasHistory) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyState}>
          <Ionicons accessible={false} name="stats-chart-outline" size={48} color={colors.primary} />
          <Text style={styles.emptyTitle}>ابدأ أول ورد</Text>
          <Text style={styles.emptyText}>
            ستظهر هنا أيامك المكتملة والجزئية، مع تعريف واضح لكل رقم.
          </Text>
          <Pressable
            onPress={startWard}
            accessibilityRole="button"
            accessibilityLabel="ابدأ ورد الآن"
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <Text style={styles.primaryButtonText}>ابدأ ورد الآن</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>تحليلات الالتزام</Text>
          <Text style={styles.headerSubtitle}>أرقام هادئة تشرح نفسها، بلا لوم ولا مقارنة.</Text>
        </View>

        <View style={[styles.heroCard, glassStyles.glassPanelLg]}>
          <View style={styles.heroContent}>
            <View style={styles.heroTextContainer}>
              <Text style={styles.sectionTitle}>معدل هذا الشهر</Text>
              <Text style={styles.rateFraction}>{monthly.completedDays} / {monthly.elapsedDays}</Text>
              <Text style={styles.description}>
                {pluralize(monthly.completedDays, dayForms)} مكتملة من أصل {pluralize(monthly.elapsedDays, dayForms)} منقضية منذ أول استخدام أو بداية الشهر، أيهما أحدث.
              </Text>
              <Text style={styles.description}>اليوم المكتمل = ورد الصباح + ورد المساء.</Text>
            </View>
            <ProgressRing progress={monthly.rate / 100} size={85} strokeWidth={7} />
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <Text style={styles.statNumber}>{pluralize(currentStreak, dayForms)}</Text>
            <Text style={styles.statLabel}>السلسلة الحالية</Text>
            <Text style={styles.statDefinition}>أيام مكتملة متتالية، وقد يحميها يوم السماح.</Text>
          </View>
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <Text style={styles.statNumber}>{pluralize(longestStreak, dayForms)}</Text>
            <Text style={styles.statLabel}>أطول سلسلة</Text>
            <Text style={styles.statDefinition}>أطول عدد متتالٍ سجلته.</Text>
          </View>
          <View style={[styles.statCard, glassStyles.glassPanel]}>
            <Text style={styles.statNumber}>{totalAthkarCount}</Text>
            <Text style={styles.statLabel}>عدّات الأذكار</Text>
            <Text style={styles.statDefinition}>مجموع النقرات المسجلة، لا عدد الأيام.</Text>
          </View>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>مؤشر الاستمرار: {strength}%</Text>
          <Text style={styles.description}>
            يقيس انتظام آخر 28 يومًا بطريقة تراكمية؛ اليوم الفائت يخفض المؤشر ولا يصفّره.
          </Text>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>نشاط آخر 7 أيام</Text>
          <View style={styles.weekCapsuleRow}>
            {weeklyData.map((day) => (
              <View
                key={day.date}
                accessible={true}
                accessibilityLabel={`${day.dayLabel}: ${day.status === 'complete' ? 'مكتمل' : day.status === 'partial' ? 'جزئي' : 'لم يكتمل'}؛ الصباح ${day.morning ? 'مكتمل' : 'لم يكتمل'}، المساء ${day.evening ? 'مكتمل' : 'لم يكتمل'}`}
                style={[
                  styles.weekCapsule,
                  fontScale > 1 && styles.weekCapsuleLargeText,
                  day.completed ? styles.weekCapsuleCompleted : styles.weekCapsuleEmpty,
                  day.date === today && styles.weekCapsuleToday,
                ]}
              >
                {day.completed ? (
                  <Ionicons accessible={false} name="checkmark-circle" size={18} color={colors.primary} />
                ) : day.partial ? (
                  <Ionicons accessible={false} name="remove-circle-outline" size={18} color={colors.secondary} />
                ) : (
                  <View style={styles.weekCapsuleDot} />
                )}
                <Text style={styles.weekCapsuleLabel}>{DAY_ABBREVIATIONS[day.dayLabel]}</Text>
                <Text style={styles.dayStatus}>
                  {day.completed ? 'مكتمل' : day.partial ? 'جزئي' : '—'}
                </Text>
                <View style={styles.wardStatusRow}>
                  <View style={styles.wardStatusItem}>
                    <Text style={styles.wardStatus}>ص</Text>
                    {day.morning ? (
                      <Ionicons accessible={false} name="checkmark" size={13} color={colors.primary} />
                    ) : (
                      <Text style={styles.wardStatus}>—</Text>
                    )}
                  </View>
                  <Text style={styles.wardStatus}>·</Text>
                  <View style={styles.wardStatusItem}>
                    <Text style={styles.wardStatus}>م</Text>
                    {day.evening ? (
                      <Ionicons accessible={false} name="checkmark" size={13} color={colors.primary} />
                    ) : (
                      <Text style={styles.wardStatus}>—</Text>
                    )}
                  </View>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.description}>
            «جزئي» يعني إتمام الصباح أو المساء فقط. ص = الصباح، م = المساء.
          </Text>
        </View>

        <Pressable
          onPress={openWeeklyStats}
          accessibilityRole="button"
          accessibilityLabel="عرض الإحصاءات الأسبوعية"
          style={({ pressed }) => [styles.weeklyStatsCard, glassStyles.glassPanel, pressed && styles.pressed]}
        >
          <Ionicons accessible={false} name="bar-chart-outline" size={26} color={colors.primary} />
          <View style={styles.weeklyStatsTextContainer}>
            <Text style={styles.weeklyStatsTitle}>الإحصاءات الأسبوعية</Text>
            <Text style={styles.weeklyStatsSubtitle}>تفاصيل الصباح والمساء والنوم ومقارنة الأسبوعين</Text>
          </View>
          <Ionicons accessible={false} name="chevron-back" size={22} color={colors.textSecondary} />
        </Pressable>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>يوم السماح</Text>
          <Text style={styles.graceStatus}>
            {grace.available ? 'يوم السماح متاح هذا الشهر.' : 'استُخدم يوم السماح هذا الشهر.'}
          </Text>
          <Text style={styles.description}>{grace.explanation}</Text>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>أصلح الأمس</Text>
          <Text style={styles.description}>
            يسجل وردَي أمس مكتملَين إن لم يكونا كذلك. بقي {pluralize(repair.remainingThisMonth, { one: 'إصلاح', two: 'إصلاحان', few: 'إصلاحات', many: 'إصلاحًا' })} هذا الشهر.
          </Text>
          <Text style={styles.description}>
            استُخدم {pluralize(repair.usedThisMonth, { one: 'إصلاح', two: 'إصلاحان', few: 'إصلاحات', many: 'إصلاحًا' })} من إصلاحين شهريًا، وكل إصلاح مسجل.
          </Text>
          {repair.reason && <Text style={styles.description}>{repair.reason}</Text>}
          <Pressable
            onPress={handleRepair}
            disabled={!repair.canRepair}
            accessibilityRole="button"
            accessibilityLabel="إصلاح الأمس"
            accessibilityState={{ disabled: !repair.canRepair }}
            style={({ pressed }) => [styles.secondaryButton, !repair.canRepair && styles.disabled, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryButtonText}>إصلاح الأمس</Text>
          </Pressable>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>تفاصيل الورد هذا الشهر</Text>
          {([
            ['morning', 'أذكار الصباح'],
            ['evening', 'أذكار المساء'],
            ['sleep', 'أذكار النوم'],
          ] as const).map(([key, label]) => (
            <View key={key} style={styles.breakdownItem}>
              <View style={styles.breakdownHeader}>
                <Text style={styles.breakdownLabel}>{label}</Text>
                <Text style={styles.breakdownCount}>
                  {pluralize(categoryBreakdown[key], dayForms)} / {pluralize(monthly.elapsedDays, dayForms)}
                </Text>
              </View>
              <Text style={styles.description}>
                أيام أُتم فيها هذا الورد، كل ورد مستقل. المقام هو الأيام المنقضية نفسها أعلاه.
              </Text>
            </View>
          ))}
        </View>

        <View style={[styles.motivationCard, glassStyles.glassPanelLg]}>
          <Ionicons accessible={false} name="heart-outline" size={24} color={colors.secondary} />
          <Text style={styles.motivationText}>{getStreakMessage(currentStreak)}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default DashboardScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { alignItems: 'flex-end', marginBottom: spacing.lg },
  headerTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  headerSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginTop: spacing.xs,
  },
  heroCard: { padding: spacing.md, marginBottom: spacing.md },
  heroContent: { flexDirection: 'row-reverse', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
  heroTextContainer: { flex: 1, minWidth: 160, alignItems: 'flex-end' },
  rateFraction: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    textAlign: 'left',
  },
  statsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  statCard: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', padding: spacing.sm },
  statNumber: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  statLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  statDefinition: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  sectionCard: { padding: spacing.md, marginBottom: spacing.md },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
    marginBottom: spacing.sm,
  },
  description: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginBottom: spacing.xs,
  },
  weekCapsuleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.xs, marginBottom: spacing.sm },
  weekCapsule: {
    flexGrow: 1,
    flexBasis: 40,
    minHeight: 94,
    marginHorizontal: 2,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  weekCapsuleCompleted: { backgroundColor: colors.primarySurfaceSoft, borderColor: colors.primary },
  weekCapsuleLargeText: { flexBasis: '45%', marginHorizontal: 0 },
  weekCapsuleEmpty: { backgroundColor: colors.neutralSurfaceSoft, borderColor: colors.surfaceBorder },
  weekCapsuleToday: { borderColor: colors.secondary },
  weekCapsuleDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surfaceHighlight },
  weekCapsuleLabel: { fontFamily: typography.fonts.uiBold, fontSize: 13, color: colors.textPrimary },
  dayStatus: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary },
  wardStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  wardStatusItem: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 18 },
  wardStatus: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary },
  weeklyStatsCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.md,
    minHeight: 64,
  },
  weeklyStatsTextContainer: { flex: 1, alignItems: 'flex-end' },
  weeklyStatsTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
  },
  weeklyStatsSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  graceStatus: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.primary,
    textAlign: 'auto',
    marginBottom: spacing.xs,
  },
  breakdownItem: { marginBottom: spacing.md },
  breakdownHeader: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  breakdownLabel: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, flexShrink: 1 },
  breakdownCount: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary, textAlign: 'left' },
  motivationCard: { padding: spacing.md, alignItems: 'center', gap: spacing.sm },
  motivationText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 48,
    minWidth: 180,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
  },
  primaryButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.onAccent },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primarySurface,
    marginTop: spacing.sm,
  },
  secondaryButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.primary },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: spacing.md },
  emptyTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.xl, color: colors.textPrimary },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: 24,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
