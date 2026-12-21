// components/ui/SearchZekrCard.tsx
// بطاقة نتيجة بحث في نص ذكر — الضغط عليها يفتح الفئة عند الذكر نفسه
// سياق النتيجة (الفئة + اللحظة) + تصحيحات E21 للجمع

import React, { useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getSearchResultMoment } from '@/utils/searchHelpers';
import { pluralize } from '@/utils/pluralize';
import type { ZekrSearchResult } from '@/utils/searchHelpers';

interface SearchZekrCardProps {
  result: ZekrSearchResult;
  onPress?: () => void;
  dueCategory?: string;
}

export const SearchZekrCard: React.FC<SearchZekrCardProps> = React.memo(
  ({ result, onPress, dueCategory }) => {
    const { colors, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const router = useRouter();
    const checkAndResetIfNewDay = useTasbeehStore((state) => state.checkAndResetIfNewDay);

    const momentLabel = getSearchResultMoment(result.category);
    const isDue = dueCategory && result.category === dueCategory;

    const handlePress = useCallback(() => {
      if (onPress) {
        onPress();
      } else {
        checkAndResetIfNewDay();
        router.push(`/athkar/${encodeURIComponent(result.category)}`);
      }
    }, [onPress, router, result.category, checkAndResetIfNewDay]);

    // عدد غير معروف يعرض «—» ولا يُدَّعى أنه مرة واحدة.
    const countLabel = typeof result.count === 'number' && result.count > 0
      ? pluralize(result.count, {
          one: 'مرة',
          two: 'مرتان',
          few: 'مرات',
          many: 'مرة',
        })
      : '—';

    return (
      <View style={styles.cardContainer}>
        <Pressable
          onPress={handlePress}
          style={({ pressed }) => [
            styles.card,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
            isDue && styles.cardDue,
          ]}
          accessible={true}
          accessibilityLabel={`ذكر من ${result.category}: ${result.zekr.replace(/\s+/g, ' ').trim()}. ${countLabel === '—' ? 'العدد غير محدد' : `التكرار ${countLabel}`}${isDue ? '، الورد المستحق الآن' : ''}`}
          accessibilityRole="button"
        >
          <Text style={styles.zekrText}>
            {result.zekr}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.contextContainer}>
              <Text style={styles.categoryText}>{result.category}</Text>
              <Text style={[styles.momentText, isDue && styles.momentTextDue]}>
                {isDue && (
                  <Ionicons accessible={false}
                    name="time-outline"
                    size={12}
                    color={colors.primary}
                  />
                )}
                {isDue ? ' ' : ''}
                {momentLabel}
              </Text>
            </View>
            <Text style={styles.countText}>• {countLabel}</Text>
            <View style={styles.chevronContainer}>
              <Ionicons accessible={false}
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
  cardDue: {
    borderColor: colors.primary,
    borderWidth: 1,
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
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  contextContainer: {
    flex: 1,
    minWidth: 0,
  },
  categoryText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textHighlight,
    textAlign: 'auto',
  },
  momentText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginTop: 2,
  },
  momentTextDue: {
    color: colors.primary,
    fontFamily: typography.fonts.uiBold,
  },
  countText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginStart: spacing.sm,
    flexShrink: 1,
  },
  chevronContainer: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
