// components/ui/GroupCard.tsx
// بطاقة المجموعة — تقدم موحد وشارة اللحظة دون تغيير ترتيب المكتبة

import React, { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { GroupId } from '@/constants/groups';
import { pluralize } from '@/utils/pluralize';
import { getGroupCompletionRatio } from '@/utils/athkarHelpers';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';

interface GroupCardProps {
  id: GroupId | string; // Allow custom group IDs
  title: string;
  icon: string;
  categoryCount: number;
  /** @deprecated استخدم `categories` الجديدة. للتوافق مع الشاشة القديمة (app/index.tsx). */
  categories?: readonly string[];
  index: number;
  isDue?: boolean;
  /** @deprecated التقدم يُحسب من التعريف المشترك؛ يبقى للتوافق مع الشاشة القديمة. */
  progress?: number;
  isCustom?: boolean; // Custom group indicator
  onManage?: () => void; // Custom action for custom groups
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const GroupCard: React.FC<GroupCardProps> = React.memo(
  ({
    id,
    title,
    icon,
    categoryCount,
    categories,
    index,
    isDue = false,
    isCustom = false,
    onManage,
  }) => {
    const { colors, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const router = useRouter();
    const dailyProgress = useTasbeehStore((state) => state.dailyProgress);
    const customAthkar = useCustomZekrStore((state) => state.customAthkar);
    const editedAthkar = useCustomZekrStore((state) => state.editedAthkar);
    const deletedAthkar = useCustomZekrStore((state) => state.deletedAthkar);

    // For backward compatibility: derive categories from groups.ts if not provided
    const { getGroupById } = require('@/constants/groups');
    const group = useMemo(() => getGroupById(id as GroupId), [id]);
    const resolvedCategories = categories ?? group?.categories ?? [];

    const progress = useMemo(
      () => getGroupCompletionRatio(resolvedCategories, dailyProgress),
      [resolvedCategories, dailyProgress, customAthkar, editedAthkar, deletedAthkar]
    );
    const categoryLabel = pluralize(categoryCount, {
      one: 'فئة', two: 'فئتان', few: 'فئات', many: 'فئة',
    });

    const handlePress = useCallback(() => {
      if (isCustom) {
        // Custom groups navigate to custom-group screen
        router.push(`/custom-group/${id}`);
      } else {
        router.push(`/group/${id}`);
      }
    }, [id, router, isCustom]);

    const handleManagePress = useCallback((e: React.BaseSyntheticEvent) => {
      e.stopPropagation();
      onManage?.();
    }, [onManage]);

    const isCompleted = progress >= 1;

    const accessibilityPrefix = isCustom ? 'مجموعة مخصصة، ' : 'مجموعة ';
    const accessibilityLabel = `${accessibilityPrefix}${title}، ${categoryLabel}${isDue ? '، الورد المستحق الآن' : ''}، اكتمل ${Math.round(progress * 100)} بالمئة`;

    return (
      <View style={styles.cardContainer}>
        <AnimatedPressable
          entering={reduceMotion ? undefined : FadeInDown.delay(index * 80).springify().damping(14)}
          onPress={handlePress}
          style={({ pressed }) => [
            styles.card,
            fontScale > 1.15 && styles.cardLargeText,
            glassStyles.glassPanelLg,
            pressed && { opacity: 0.85 },
            isDue && styles.cardDue,
            isCompleted && styles.cardCompleted,
          ]}
          accessible={true}
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
        >
          {isDue && (
            <View style={styles.nowBadge}>
              <Text style={styles.nowText}>الآن</Text>
            </View>
          )}
          {isCustom && (
            <View style={styles.customBadge}>
              <Text style={styles.customBadgeText}>مخصصة</Text>
            </View>
          )}
          <View style={styles.content}>
            <View style={[styles.iconCircle, isDue && styles.iconCircleDue, isDue && { marginTop: 32 * Math.max(1, fontScale) }]}>
              <Ionicons accessible={false}
                name={icon as keyof typeof Ionicons.glyphMap}
                size={22}
                color={isCompleted ? colors.secondary : colors.primary}
              />
            </View>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Text style={styles.subtitle}>{categoryLabel}</Text>
            <Text style={styles.progressText}>اكتمل {Math.round(progress * 100)}٪</Text>
          </View>
          <View
            style={styles.progressTrack}
            accessibilityRole="progressbar"
            accessibilityLabel={`تقدم ${title}`}
            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${Math.round(progress * 100)}%` },
                isCompleted && { backgroundColor: colors.secondary },
              ]}
            />
          </View>
        </AnimatedPressable>
        {isCustom && onManage && (
          <Pressable
            onPress={handleManagePress}
            style={styles.manageButton}
            accessibilityLabel={`إدارة مجموعة ${title}`}
            accessibilityRole="button"
            // No hitSlop needed - button is now 48x48
          >
            <Ionicons accessible={false} name="create-outline" size={20} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
    );
  }
);

GroupCard.displayName = 'GroupCard';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  card: {
    width: '48%',
    minHeight: 150,
    marginBottom: spacing.md,
    overflow: 'hidden',
    position: 'relative',
  },
  // Half-width cards squeeze long titles at large system font; go full width.
  cardLargeText: {
    width: '100%',
  },
  cardDue: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.primarySurfaceSoft,
  },
  cardCompleted: {
    borderColor: colors.success,
  },
  nowBadge: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    zIndex: 2,
  },
  nowText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.onAccent,
  },
  customBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.secondarySurface,
    zIndex: 2,
  },
  customBadgeText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xs,
    color: colors.secondary,
  },
  iconCircleDue: {
    marginTop: 32,
  },
  content: {
    padding: spacing.md,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySurfaceStrong,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  progressText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  progressTrack: {
    height: 3,
    backgroundColor: colors.neutralSurfaceStrong,
    width: '100%',
    position: 'absolute',
    bottom: 0,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
  cardContainer: {
    width: '48%',
    minHeight: 150,
    marginBottom: spacing.md,
    overflow: 'visible',
    position: 'relative',
  },
  manageButton: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
