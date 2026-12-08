// components/ui/StreakWidget.tsx
// ويدجت السلسلة — تعرض عدد أيام الالتزام المتتالية

import React, { useEffect, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStreakStore } from '@/store/useStreakStore';

const StreakWidget = React.memo(() => {
  const { glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const currentStreak = useStreakStore((s) => s.currentStreak);
  const longestStreak = useStreakStore((s) => s.longestStreak);
  const completionHistory = useStreakStore((s) => s.completionHistory);
  const getWeeklyData = useStreakStore((s) => s.getWeeklyData);
  const weeklyData = useMemo(() => getWeeklyData(), [completionHistory, getWeeklyData]);

  // أنيميشن النجمة النارية عند سلسلة > 3
  const fireScale = useSharedValue(1);
  const cardScale = useSharedValue(1);

  useEffect(() => {
    if (currentStreak > 3) {
      fireScale.value = withRepeat(
        withSequence(
          withTiming(1.15, { duration: 800, easing: Easing.inOut(Easing.ease) }),
          withTiming(1.0, { duration: 800, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
    } else {
      fireScale.value = withTiming(1);
    }
  }, [currentStreak, fireScale]);

  // أنيميشن الاحتفال عند تغير السلسلة
  useEffect(() => {
    if (currentStreak > 0) {
      cardScale.value = withSequence(
        withSpring(1.03, { damping: 8 }),
        withSpring(1.0, { damping: 12 })
      );
    }
  }, [currentStreak, cardScale]);

  const fireAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fireScale.value }],
  }));

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: cardScale.value }],
  }));

  return (
    <Animated.View style={[styles.container, glassStyles.glassPanelLg, cardAnimStyle]}>
      {/* الصف العلوي: النار + النص + العدد */}
      <View style={styles.topRow}>
        <View style={styles.streakInfo}>
          <Text style={styles.streakNumber}>{currentStreak}</Text>
          <Text style={styles.streakUnit}>يوم</Text>
        </View>

        <View style={styles.titleContainer}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>سلسلتك</Text>
            <Animated.Text style={[styles.fireEmoji, fireAnimStyle]}>🔥</Animated.Text>
          </View>
          <Text style={styles.longestText}>أطول سلسلة: {longestStreak} يوم</Text>
        </View>
      </View>

      {/* النقاط الأسبوعية */}
      <View style={styles.dotsRow}>
        {weeklyData.map((day) => (
          <View key={day.date} style={styles.dotColumn}>
            <View
              style={[
                styles.dot,
                day.completed ? styles.dotFilled : styles.dotEmpty,
              ]}
            />
            <Text style={styles.dotLabel}>
              {day.dayLabel.charAt(0)}
            </Text>
          </View>
        ))}
      </View>
    </Animated.View>
  );
});

StreakWidget.displayName = 'StreakWidget';

export { StreakWidget };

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
    marginBottom: spacing.md,
  },
  titleContainer: {
    flex: 1,
    alignItems: 'flex-end',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
  },
  fireEmoji: {
    fontSize: 22,
  },
  longestText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  streakInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  streakNumber: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 36,
    lineHeight: 42,
    color: colors.secondary,
  },
  streakUnit: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  dotColumn: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dotFilled: {
    backgroundColor: colors.primary,
  },
  dotEmpty: {
    backgroundColor: colors.surfaceHighlight,
  },
  dotLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: 10,
    color: colors.textSecondary,
  },
});
