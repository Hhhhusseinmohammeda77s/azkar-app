// app/weekly-stats.tsx
// إحصائيات أسبوعية مستقلة — أوراد مكتملة، رسم يومي، ومقارنة بالأسبوع السابق

import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';

const WeeklyStatsScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const completionHistory = useStreakStore((s) => s.completionHistory);
  const lastResetDate = useTasbeehStore((s) => s.lastResetDate);
  const getWeeklyStats = useStreakStore((s) => s.getWeeklyStats);
  const stats = useMemo(
    () => getWeeklyStats(),
    [completionHistory, getWeeklyStats, lastResetDate]
  );
  const today = getTodayString();

  const previousWeek = stats.previousWeek;
  const wardsDifference = previousWeek
    ? stats.completedWards - previousWeek.completedWards
    : 0;
  const daysDifference = previousWeek
    ? stats.completedDays - previousWeek.completedDays
    : 0;
  const trendIcon = wardsDifference > 0
    ? 'trending-up'
    : wardsDifference < 0
      ? 'trending-down'
      : 'remove-outline';
  const trendColor = wardsDifference > 0
    ? colors.primary
    : wardsDifference < 0
      ? colors.secondary
      : colors.textSecondary;
  const trendLabel = wardsDifference > 0
    ? `أعلى بـ ${wardsDifference} أوراد`
    : wardsDifference < 0
      ? `أقل بـ ${Math.abs(wardsDifference)} أوراد`
      : 'نفس عدد الأوراد المكتملة';

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>الإحصاءات الأسبوعية</Text>
          <Text style={styles.headerSubtitle}>
            نظرة تفصيلية على أورادك خلال آخر سبعة أيام
          </Text>
        </View>

        {/* ملخص الأسبوع */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, glassStyles.glassPanel]}>
            <Ionicons name="checkbox-outline" size={24} color={colors.primary} />
            <Text style={styles.summaryNumber}>{stats.completedWards} / 21</Text>
            <Text style={styles.summaryLabel}>وردًا مكتملًا</Text>
          </View>
          <View style={[styles.summaryCard, glassStyles.glassPanel]}>
            <Ionicons name="calendar-outline" size={24} color={colors.secondary} />
            <Text style={styles.summaryNumber}>{stats.completedDays} / 7</Text>
            <Text style={styles.summaryLabel}>يومًا مكتملًا</Text>
          </View>
        </View>
        <Text style={styles.summaryNote}>
          يكتمل اليوم بإتمام وردَي الصباح والمساء معًا. إجمالي الأوراد يشمل الصباح والمساء والنوم.
        </Text>

        {/* الرسم اليومي */}
        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>الأوراد المكتملة يوميًا</Text>
          <View style={styles.chart}>
            {stats.days.map((day) => (
              <View key={day.date} style={styles.chartDay}>
                <Text style={styles.wardCount}>{day.completedWards}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: `${(day.completedWards / 3) * 100}%`,
                        backgroundColor: day.completedWards > 0
                          ? colors.primary
                          : colors.surfaceHighlight,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.dayLabel,
                    day.date === today && styles.todayLabel,
                  ]}
                >
                  {day.dayLabel}
                </Text>
              </View>
            ))}
          </View>
          <Text style={styles.chartHint}>ارتفاع العمود يوضح عدد الأوراد المكتملة من 3: الصباح والمساء والنوم</Text>
        </View>

        {/* أفضل يوم */}
        <View style={[styles.bestDayCard, glassStyles.glassPanel]}>
          <View style={styles.bestDayIcon}>
            <Ionicons name="trophy-outline" size={28} color={colors.secondary} />
          </View>
          <View style={styles.bestDayTextContainer}>
            <Text style={styles.bestDayLabel}>أفضل يوم هذا الأسبوع</Text>
            <Text style={styles.bestDayName}>
              {stats.bestDay && stats.bestDay.completedWards > 0
                ? stats.bestDay.dayLabel
                : 'لم تُسجل أوراد مكتملة بعد'}
            </Text>
            {stats.bestDay && stats.bestDay.completedWards > 0 && (
              <Text style={styles.bestDayDetail}>
                {stats.bestDay.completedWards} من 3 أوراد مكتملة
              </Text>
            )}
          </View>
        </View>

        {/* المقارنة بالأسبوع السابق */}
        <View style={[styles.sectionCard, glassStyles.glassPanelLg]}>
          <Text style={styles.sectionTitle}>مقارنة بالأسبوع السابق</Text>
          {previousWeek ? (
            <>
              <View style={styles.trendRow}>
                <Ionicons name={trendIcon} size={24} color={trendColor} />
                <Text style={[styles.trendLabel, { color: trendColor }]}>
                  {trendLabel}
                </Text>
              </View>
              <View style={styles.comparisonRow}>
                <Text style={styles.comparisonLabel}>الأوراد المكتملة</Text>
                <Text style={styles.comparisonValues}>
                  {stats.completedWards} / 21
                  <Text style={styles.previousValue}>  مقابل {previousWeek.completedWards} / 21</Text>
                </Text>
              </View>
              <View style={styles.comparisonRow}>
                <Text style={styles.comparisonLabel}>الأيام المكتملة</Text>
                <Text style={styles.comparisonValues}>
                  {stats.completedDays} / 7
                  <Text style={styles.previousValue}>  مقابل {previousWeek.completedDays} / 7</Text>
                </Text>
              </View>
              <Text style={styles.comparisonNote}>
                {daysDifference === 0
                  ? 'عدد الأيام المكتملة مطابق للأسبوع السابق.'
                  : daysDifference > 0
                    ? `أكملت ${daysDifference} يومًا إضافيًا عن الأسبوع السابق.`
                    : `أكملت ${Math.abs(daysDifference)} يومًا أقل من الأسبوع السابق.`}
              </Text>
            </>
          ) : (
            <View style={styles.emptyComparison}>
              <Ionicons name="time-outline" size={36} color={colors.textSecondary} />
              <Text style={styles.emptyTitle}>لا توجد بيانات للأسبوع السابق بعد</Text>
              <Text style={styles.emptyDescription}>
                ستظهر المقارنة عندما يحتوي سجلك على نشاط مسجل خلال الأيام من 7 إلى 13 يومًا مضت.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default WeeklyStatsScreen;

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
    alignItems: 'flex-end',
    marginBottom: spacing.lg,
  },
  headerTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    lineHeight: typography.sizes.xl * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  headerSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row-reverse',
    gap: spacing.md,
  },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.xs,
  },
  summaryNumber: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    lineHeight: typography.sizes.xl * typography.lineHeights.ui,
    color: colors.textPrimary,
  },
  summaryLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  summaryNote: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  sectionCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
    marginBottom: spacing.lg,
  },
  chart: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 208,
  },
  chartDay: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
  },
  wardCount: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xs,
    color: colors.textPrimary,
  },
  barTrack: {
    width: 26,
    height: 144,
    justifyContent: 'flex-end',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    minHeight: 3,
    borderRadius: radius.sm,
  },
  dayLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  todayLabel: {
    fontFamily: typography.fonts.uiBold,
    color: colors.secondary,
  },
  chartHint: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  bestDayCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  bestDayIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHighlight,
  },
  bestDayTextContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  bestDayLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  bestDayName: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  bestDayDetail: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.primary,
    textAlign: 'right',
  },
  trendRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  trendLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
  },
  comparisonRow: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
    gap: spacing.sm,
  },
  comparisonLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
  },
  comparisonValues: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
    textAlign: 'left',
  },
  previousValue: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
  },
  comparisonNote: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
    marginTop: spacing.md,
  },
  emptyComparison: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptyDescription: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
