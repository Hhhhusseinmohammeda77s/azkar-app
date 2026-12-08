// components/ui/SearchZekrCard.tsx
// بطاقة نتيجة بحث في نص ذكر — الضغط عليها يفتح فئة الذكر

import React, { useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ZekrSearchResult } from '@/utils/searchHelpers';

interface SearchZekrCardProps {
  result: ZekrSearchResult;
}

export const SearchZekrCard: React.FC<SearchZekrCardProps> = React.memo(
  ({ result }) => {
    const { colors, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const router = useRouter();
    const checkAndResetIfNewDay = useTasbeehStore((state) => state.checkAndResetIfNewDay);

    const handlePress = useCallback(() => {
      checkAndResetIfNewDay();
      router.push(`/athkar/${encodeURIComponent(result.category)}`);
    }, [router, result.category, checkAndResetIfNewDay]);

    return (
      <View style={styles.cardContainer}>
        <Pressable
          onPress={handlePress}
          style={({ pressed }) => [
            styles.card,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessible={true}
          accessibilityLabel={`ذكر من ${result.category}`}
          accessibilityRole="button"
        >
          <Text style={styles.zekrText} numberOfLines={2}>
            {result.zekr}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.categoryText}>{result.category}</Text>
            <Text style={styles.countText}>• {result.count > 0 ? result.count : 1} مرة</Text>
            <View style={styles.chevronContainer}>
              <Ionicons
                name="chevron-back-outline"
                size={18}
                color={colors.textSecondary}
              />
            </View>
          </View>
        </Pressable>
      </View>
    );
  }
);

SearchZekrCard.displayName = 'SearchZekrCard';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  cardContainer: {
    marginBottom: spacing.sm,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  zekrText: {
    fontFamily: typography.fonts.athkar,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.athkar,
    color: colors.textAthkar,
    // المحاذاة الطبيعية (يمين للعربية) — 'right' يعكسها React Native على Android مع RTL فتظهر يساراً.
    textAlign: 'auto',
    marginBottom: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textHighlight,
    textAlign: 'auto',
  },
  countText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginRight: spacing.sm,
  },
  chevronContainer: {
    flex: 1,
    alignItems: 'flex-start',
  },
});
