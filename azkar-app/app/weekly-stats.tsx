// app/weekly-stats.tsx
// آخر سبعة أيام: الصباح والمساء والنوم مستقلة، واليوم الجزئي ظاهر.

import React, { useMemo, useState, useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { useFocusEffect } from 'expo-router';
import { useMomentClock } from '@/utils/moments';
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
const wardForms = { one: 'ورد', two: 'وردان', few: 'أوراد', many: 'وردًا' };

const WeeklyStatsScreen = () => {
  const { colors, glassStyles, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const completionHistory = useStreakStore((state) => state.completionHistory);
  const getWeeklyStats = useStreakStore((state) => state.getWeeklyStats);
  const now = useMomentClock();
  const [today, setToday] = useState(getTodayString);
  useFocusEffect(useCallback(() => {
    setToday(getTodayString());
  }, [now]));
  const stats = useMemo(() => getWeeklyStats(), [completionHistory, getWeeklyStats, today]);
  const previousWeek = stats.previousWeek;
  const wardsDifference = previousWeek ? stats.completedWards - previousWeek.completedWards : 0;
  const daysDifference = previousWeek ? stats.completedDays - previousWeek.completedDays : 0;
  const trendIcon = wardsDifference > 0 ? 'trending-up' : wardsDifference < 0 ? 'trending-down' : 'remove-outline';
  const trendColor = wardsDifference > 0 ? colors.primary : colors.textSecondary;
  const trendLabel = wardsDifference > 0
    ? `أعلى بـ ${pluralize(wardsDifference, wardForms)}`
    : wardsDifference < 0
      ? `أقل بـ ${pluralize(Math.abs(wardsDifference), wardForms)}`
      : 'نفس عدد الأوراد المكتملة';

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>الإحصاءات الأسبوعية</Text>
          <Text style={styles.headerSubtitle}>سبعة أيام تنتهي باليوم، لا أسبوع تقويمي ثابت.</Text>
        </View>

        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, glassStyles.glassPanel]}>
            <Ionicons accessible={false} name="checkbox-outline" size={24} color={colors.primary} />
            <Text style={styles.summaryNumber}>{pluralize(stats.completedWards, wardForms)} / 21</Text>
            <Text style={styles.summaryLabel}>أوراد مكتملة</Text>
            <Text style={styles.definition}>كل صباح ومساء ونوم = ورد مستقل.</Text>
          </View>
          <View style={[styles.summaryCard, glassStyles.glassPanel]}>
            <Ionicons accessible={false} name="calendar-outline" size={24} color={colors.secondary} />
            <Text style={styles.summaryNumber}>{pluralize(stats.completedDays, dayForms)} / 7</Text>
            <Text style={styles.summaryLabel}>أيام مكتملة</Text>
            <Text style={styles.definition}>اليوم المكتمل = ورد الصباح + ورد المساء.</Text>
          </View>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>الأوراد المكتملة يوميًا</Text>
          <View style={styles.chart}>
            {stats.days.map((day) => (
              <View
                key={day.date}
                style={[styles.chartDay, fontScale > 1 && styles.chartDayLargeText]}
                accessible={true}
                accessibilityLabel={`${day.dayLabel}: ${pluralize(day.completedWards, wardForms)}؛ الصباح ${day.morning ? 'مكتمل' : 'لم يكتمل'}، المساء ${day.evening ? 'مكتمل' : 'لم يكتمل'}، النوم ${day.sleep ? 'مكتمل' : 'لم يكتمل'}`}
              >
                <Text style={styles.wardCount}>{day.completedWards}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${(day.completedWards / 3) * 100}%`,
                        backgroundColor: day.completedWards > 0 ? colors.primary : colors.surfaceHighlight,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.dayLabel, day.date === today && styles.todayLabel]}>
                  {DAY_ABBREVIATIONS[day.dayLabel]}
                </Text>
                <Text style={styles.dayState}>{day.completed ? 'مكتمل' : day.partial ? 'جزئي' : '—'}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.chartHint}>
            ارتفاع العمود من 3: صباح + مساء + نوم. «جزئي» = صباح أو مساء فقط.
          </Text>
          <View style={styles.wardsTable}>
            {stats.days.map((day) => (
              <View key={day.date} style={styles.wardRow}>
                <Text style={styles.wardDay}>{day.dayLabel}</Text>
                <Text style={styles.wardValue}>الصباح: {day.morning ? 'مكتمل' : 'لم يكتمل'}</Text>
                <Text style={styles.wardValue}>المساء: {day.evening ? 'مكتمل' : 'لم يكتمل'}</Text>
                <Text style={styles.wardValue}>النوم: {day.sleep ? 'مكتمل' : 'لم يكتمل'}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.bestDayCard, glassStyles.glassPanel]}>
          <Ionicons accessible={false} name="trophy-outline" size={28} color={colors.secondary} />
          <View style={styles.bestDayTextContainer}>
            <Text style={styles.bestDayLabel}>أفضل يوم هذا الأسبوع</Text>
            <Text style={styles.bestDayName}>
              {stats.bestDay && stats.bestDay.completedWards > 0
                ? stats.bestDay.dayLabel
                : 'لم تُسجل أوراد مكتملة بعد'}
            </Text>
            {stats.bestDay && stats.bestDay.completedWards > 0 && (
              <Text style={styles.bestDayDetail}>
                {pluralize(stats.bestDay.completedWards, wardForms)} مكتملة من 3
              </Text>
            )}
          </View>
        </View>

        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>مقارنة بالأسبوع السابق</Text>
          {previousWeek ? (
            <>
              <View style={styles.trendRow}>
                <Ionicons accessible={false} name={trendIcon} size={24} color={trendColor} />
                <Text style={[styles.trendLabel, { color: trendColor }]}>{trendLabel}</Text>
              </View>
              <View style={styles.comparisonRow}>
                <Text style={styles.comparisonLabel}>الأوراد المكتملة</Text>
                <Text style={styles.comparisonValues}>
                  {stats.completedWards} / 21
                  <Text style={styles.previousValue}> مقابل {previousWeek.completedWards} / 21</Text>
                </Text>
              </View>
              <View style={styles.comparisonRow}>
                <Text style={styles.comparisonLabel}>الأيام المكتملة</Text>
                <Text style={styles.comparisonValues}>
                  {stats.completedDays} / 7
                  <Text style={styles.previousValue}> مقابل {previousWeek.completedDays} / 7</Text>
                </Text>
              </View>
              <Text style={styles.comparisonNote}>
                {daysDifference === 0
                  ? 'عدد الأيام المكتملة مطابق للأسبوع السابق.'
                  : daysDifference > 0
                    ? `أكملت ${pluralize(daysDifference, dayForms)} إضافية عن الأسبوع السابق.`
                    : `أكملت ${pluralize(Math.abs(daysDifference), dayForms)} أقل من الأسبوع السابق.`}
              </Text>
              <Text style={styles.definition}>لكل أسبوع 7 أيام و21 وردًا ممكنًا، بالتعريف نفسه.</Text>
            </>
          ) : (
            <View style={styles.emptyComparison}>
              <Ionicons accessible={false} name="time-outline" size={36} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>مقارنة الأسبوع السابق غير متاحة بعد</Text>
              <Text style={styles.emptyDescription}>ستظهر المقارنة عندما تقع الأيام السبعة السابقة كاملة ضمن فترة استخدامك المسجلة.</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default WeeklyStatsScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { alignItems: 'flex-end', marginBottom: spacing.lg },
  headerTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.xl, color: colors.textPrimary },
  headerSubtitle: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.base, color: colors.textSecondary, textAlign: 'auto', marginTop: spacing.xs },
  summaryRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.md },
  summaryCard: { flexGrow: 1, flexBasis: 130, alignItems: 'center', padding: spacing.md, gap: spacing.xs },
  summaryNumber: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'center' },
  summaryLabel: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textSecondary },
  definition: { fontFamily: typography.fonts.ui, fontSize: 13, lineHeight: 20, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs },
  sectionCard: { padding: spacing.md, marginBottom: spacing.md },
  sectionTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'auto', marginBottom: spacing.md },
  chart: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: spacing.xs, minHeight: 224 },
  chartDay: { flexGrow: 1, flexBasis: 40, alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm },
  chartDayLargeText: { flexBasis: '45%' },
  wardCount: { fontFamily: typography.fonts.uiBold, fontSize: 13, color: colors.textPrimary },
  barTrack: { width: 26, height: 144, justifyContent: 'flex-end', backgroundColor: colors.surface, borderRadius: radius.sm, overflow: 'hidden' },
  barFill: { width: '100%', minHeight: 3, borderRadius: radius.sm },
  dayLabel: { fontFamily: typography.fonts.uiBold, fontSize: 13, color: colors.textSecondary },
  todayLabel: { color: colors.secondary },
  dayState: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary },
  chartHint: { fontFamily: typography.fonts.ui, fontSize: 13, lineHeight: 20, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.md },
  wardsTable: { marginTop: spacing.md },
  wardRow: { borderTopWidth: 1, borderTopColor: colors.surfaceBorder, paddingVertical: spacing.sm },
  wardDay: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'auto', marginBottom: spacing.xs },
  wardValue: { fontFamily: typography.fonts.ui, fontSize: 13, lineHeight: 20, color: colors.textSecondary, textAlign: 'auto' },
  bestDayCard: { flexDirection: 'row-reverse', alignItems: 'center', padding: spacing.md, marginBottom: spacing.md, gap: spacing.md },
  bestDayTextContainer: { flex: 1, alignItems: 'flex-end' },
  bestDayLabel: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary },
  bestDayName: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.lg, color: colors.textPrimary, textAlign: 'auto' },
  bestDayDetail: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.primary },
  trendRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  trendLabel: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base },
  comparisonRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.surfaceBorder, gap: spacing.sm },
  comparisonLabel: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.base, color: colors.textPrimary, flexShrink: 1 },
  comparisonValues: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textPrimary, textAlign: 'left' },
  previousValue: { fontFamily: typography.fonts.ui, fontSize: 13, color: colors.textSecondary },
  comparisonNote: { fontFamily: typography.fonts.ui, fontSize: 13, lineHeight: 20, color: colors.textSecondary, textAlign: 'auto', marginTop: spacing.md },
  emptyComparison: { alignItems: 'center', paddingVertical: spacing.md, gap: spacing.sm },
  emptyTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'center' },
  emptyDescription: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.base, color: colors.textSecondary, textAlign: 'center' },
});
