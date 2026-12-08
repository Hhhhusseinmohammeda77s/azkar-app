// components/ui/GroupCard.tsx
// بطاقة المجموعة الرئيسية — الشاشة الرئيسية

import React, { useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { GroupId } from '@/constants/groups';

interface GroupCardProps {
  id: GroupId;
  title: string;
  icon: string;
  categoryCount: number;
  progress: number; // 0 to 1
  index: number; // For staggered animation
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const GroupCard: React.FC<GroupCardProps> = React.memo(
  ({ id, title, icon, categoryCount, progress, index }) => {
    const { colors, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const router = useRouter();

    const handlePress = useCallback(() => {
      router.push(`/group/${id}`);
    }, [id, router]);

    const isCompleted = progress >= 1;

    return (
      <AnimatedPressable
        entering={FadeInDown.delay(index * 80).springify().damping(14)}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.card,
          glassStyles.glassPanelLg,
          pressed && { opacity: 0.85 },
          isCompleted && styles.cardCompleted,
        ]}
        accessible={true}
        accessibilityLabel={`مجموعة ${title}، ${categoryCount} فئة`}
        accessibilityRole="button"
      >
        <View style={styles.content}>
          <View style={styles.iconCircle}>
            <Ionicons
              name={icon as keyof typeof Ionicons.glyphMap}
              size={22}
              color={isCompleted ? colors.secondary : colors.primary}
            />
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.subtitle}>{categoryCount} فئة</Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(progress * 100)}%` },
              isCompleted && { backgroundColor: colors.secondary },
            ]}
          />
        </View>
      </AnimatedPressable>
    );
  }
);

GroupCard.displayName = 'GroupCard';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  card: {
    width: '48%',
    minHeight: 130,
    marginBottom: spacing.md,
    overflow: 'hidden', // to keep the progress bar inside radius
  },
  cardCompleted: {
    borderColor: colors.success,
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
    backgroundColor: colors.primarySurfaceStrong, // colors.primary at 15% opacity
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'center',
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
});
