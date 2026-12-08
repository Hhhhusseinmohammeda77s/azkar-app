// components/features/TasbeehCounter.tsx
// عداد التسبيح — Touch target كبير + Haptic feedback

import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Dimensions,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useTasbeehStore } from '@/store/useTasbeehStore';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface TasbeehCounterProps {
  zekrId: string;
  targetCount: number;
  zekrText: string;
}

export const TasbeehCounter: React.FC<TasbeehCounterProps> = React.memo(
  ({ zekrId, targetCount, zekrText }) => {
    const { colors, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const incrementCount = useTasbeehStore((state) => state.incrementCount);
    const currentCount = useTasbeehStore(
      (state) => state.dailyProgress[zekrId] ?? 0
    );

    const isCompleted = useMemo(
      () => currentCount >= targetCount,
      [currentCount, targetCount]
    );

    const progressRatio = useMemo(
      () => Math.min(currentCount / targetCount, 1),
      [currentCount, targetCount]
    );

    const handlePress = useCallback(() => {
      if (isCompleted) return;

      incrementCount(zekrId, targetCount);

      if (currentCount + 1 >= targetCount) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
    }, [zekrId, currentCount, targetCount, isCompleted, incrementCount]);

    const progressColor = isCompleted ? colors.secondary : colors.primary;

    return (
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [
          styles.touchTarget,
          pressed && !isCompleted && styles.touchTargetPressed,
        ]}
        accessible={true}
        accessibilityLabel={`عداد التسبيح، ${currentCount} من ${targetCount}، اضغط للتسبيح`}
        accessibilityRole="button"
        disabled={isCompleted}
      >
        {/* مؤشر التقدم الخلفي */}
        <View
          style={[
            styles.progressBackground,
            {
              height: `${progressRatio * 100}%`,
              backgroundColor: isCompleted
                ? colors.success
                : colors.surfaceHighlight,
            },
          ]}
        />

        {/* المحتوى الرئيسي */}
        <View style={styles.content}>
          {/* العداد الرقمي */}
          <View style={styles.counterDisplay}>
            <Text style={[styles.currentCount, { color: progressColor }]}>
              {currentCount}
            </Text>
            <Text style={styles.separator}>/</Text>
            <Text style={styles.targetCount}>{targetCount}</Text>
          </View>

          {/* أيقونة الاكتمال أو التعليمات */}
          {isCompleted ? (
            <View style={styles.completedContainer}>
              <Ionicons
                name="checkmark-circle"
                size={48}
                color={colors.secondary}
              />
              <Text style={styles.completedText}>
                ما شاء الله، أتممت الذكر
              </Text>
            </View>
          ) : (
            <Text style={styles.instruction}>
              اضغط في أي مكان للتسبيح
            </Text>
          )}
        </View>
      </Pressable>
    );
  }
);

TasbeehCounter.displayName = 'TasbeehCounter';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  touchTarget: {
    minHeight: SCREEN_HEIGHT * 0.5,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  touchTargetPressed: {
    backgroundColor: colors.surfaceHighlight,
  },
  progressBackground: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    opacity: 0.3,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    zIndex: 1,
  },
  counterDisplay: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: spacing.lg,
  },
  currentCount: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 72,
    textAlign: 'center',
  },
  separator: {
    fontFamily: typography.fonts.ui,
    fontSize: 32,
    color: colors.textSecondary,
    marginHorizontal: spacing.xs,
  },
  targetCount: {
    fontFamily: typography.fonts.ui,
    fontSize: 32,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  instruction: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  completedContainer: {
    alignItems: 'center',
  },
  completedText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.secondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
