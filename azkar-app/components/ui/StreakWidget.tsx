// components/ui/StreakWidget.tsx
// ملخص هادئ للسلسلة والاستمرار ويوم السماح.

import React, { useMemo, useState, useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { useFocusEffect } from 'expo-router';
import { useMomentClock } from '@/utils/moments';
import { pluralize } from '@/utils/pluralize';
import { formatPercentArabic } from '@/utils/arabicNumbers';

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

export const StreakWidget = React.memo(() => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const currentStreak = useStreakStore((state) => state.currentStreak);
  const longestStreak = useStreakStore((state) => state.longestStreak);
  const completionHistory = useStreakStore((state) => state.completionHistory);
  const graceUsedDates = useStreakStore((state) => state.graceUsedDates);
  const getWeeklyData = useStreakStore((state) => state.getWeeklyData);
  const getStreakStrength = useStreakStore((state) => state.getStreakStrength);
  const getGraceStatus = useStreakStore((state) => state.getGraceStatus);
  const now = useMomentClock();
  const [today, setToday] = useState(getTodayString);
  useFocusEffect(useCallback(() => {
    setToday(getTodayString());
  }, [now]));
  const weeklyData = useMemo(() => getWeeklyData(), [completionHistory, getWeeklyData, today]);
  const strength = useMemo(
    () => getStreakStrength(),
    [completionHistory, getStreakStrength, today],
  );
  const grace = useMemo(() => getGraceStatus(), [graceUsedDates, getGraceStatus, today]);

  return (
    <View style={[styles.container, glassStyles.glassPanelLg]}>
      <View style={styles.topRow}>
        <View style={styles.titleContainer}>
          <View style={styles.titleRow}>
            <Ionicons accessible={false} name="flame-outline" size={24} color={colors.secondary} />
            <Text style={styles.title}>سلسلتك</Text>
          </View>
          <Text style={styles.longestText}>
            أطول سلسلة: {pluralize(longestStreak, dayForms)}
          </Text>
        </View>
        <Text style={styles.streakNumber}>{pluralize(currentStreak, dayForms)}</Text>
      </View>
      <Text style={styles.definition}>اليوم المكتمل = ورد الصباح + ورد المساء.</Text>

      <View style={styles.detailsRow}>
        <Text style={styles.detailText}>مؤشر الاستمرار: {formatPercentArabic(strength)}</Text>
        <Text style={styles.detailText}>
          {grace.available ? 'يوم السماح متاح هذا الشهر' : 'استُخدم يوم السماح هذا الشهر'}
        </Text>
      </View>
      <Text style={styles.definition}>{grace.explanation}</Text>
      <Text style={styles.definition}>
        يقيس المؤشر انتظام آخر ٢٨ يومًا؛ اليوم الفائت يخفضه ولا يصفّره.
      </Text>

      <View style={styles.dotsRow}>
        {weeklyData.map((day) => (
          <View key={day.date} style={styles.dotColumn}>
            <View
              style={[
                styles.dot,
                day.status === 'complete' && styles.dotFilled,
                day.status === 'partial' && styles.dotPartial,
              ]}
            >
              {day.status === 'partial' && <View style={styles.partialCover} />}
            </View>
            <Text style={styles.dotLabel}>{DAY_ABBREVIATIONS[day.dayLabel]}</Text>
            <Text style={styles.dayState}>
              {day.status === 'complete' ? 'مكتمل' : day.status === 'partial' ? 'جزئي' : '—'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
});

StreakWidget.displayName = 'StreakWidget';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
  },
  longestText: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'auto',
  },
  streakNumber: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.secondary,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  definition: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  detailText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.primary,
    textAlign: 'auto',
  },
  dotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: spacing.xs,
    rowGap: spacing.md,
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  dotColumn: {
    // ٤+٣ ككبسولات dashboard: سبعة أعمدة تقصّ «مكتمل» عند ٣٢٠dp.
    flexBasis: '23%',
    flexGrow: 1,
    maxWidth: '23.8%',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.surfaceHighlight,
    overflow: 'hidden',
  },
  dotFilled: {
    backgroundColor: colors.primary,
  },
  dotPartial: {
    backgroundColor: colors.primary,
  },
  partialCover: {
    width: '50%',
    height: '100%',
    backgroundColor: colors.surfaceHighlight,
  },
  dotLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 13,
    color: colors.textSecondary,
  },
  dayState: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    color: colors.textSecondary,
  },
});
