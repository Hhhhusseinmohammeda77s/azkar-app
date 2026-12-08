// app/search.tsx
// شاشة البحث — فئات (135) + نصوص الأذكار (345)، بدون تشكيل

import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getGroupByCategory } from '@/constants/groups';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { getAllCategories } from '@/utils/athkarHelpers';
import {
  searchCategories,
  searchZekrText,
  type ZekrSearchResult,
} from '@/utils/searchHelpers';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { SearchZekrCard } from '@/components/ui/SearchZekrCard';

// ─── عناصر القائمة الموحدة ─────────────────────────────────────

type SearchListItem =
  | { type: 'header'; key: string; title: string }
  | { type: 'category'; key: string; category: string }
  | { type: 'zekr'; key: string; result: ZekrSearchResult };

const ZEKR_RESULT_LIMIT = 50;

const SearchScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const customAthkar = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);

  const [query, setQuery] = useState('');

  const trimmedQuery = query.trim();

  // ─── النتائج — تُحسب فقط عند تغير الاستعلام ────────────────
  const { categoryResults, zekrResults, allCategories } = useMemo(() => {
    if (trimmedQuery.length === 0) {
      return {
        categoryResults: [] as string[],
        zekrResults: [] as ZekrSearchResult[],
        allCategories: getAllCategories(),
      };
    }
    return {
      categoryResults: searchCategories(trimmedQuery),
      zekrResults: searchZekrText(trimmedQuery, ZEKR_RESULT_LIMIT, {
        customAthkar,
        editedAthkar,
        deletedAthkar,
      }),
      allCategories: [] as string[],
    };
  }, [trimmedQuery, customAthkar, editedAthkar, deletedAthkar]);

  // ─── بناء عناصر القائمة: عناوين أقسام + نتائج ──────────────
  const listItems = useMemo<SearchListItem[]>(() => {
    if (trimmedQuery.length === 0) {
      return [
        {
          type: 'header',
          key: 'header-all',
          title: 'كل الفئات — اكتب كلمة للبحث في نصوص الأذكار',
        },
        ...allCategories.map((category) => ({
          type: 'category' as const,
          key: `cat-${category}`,
          category,
        })),
      ];
    }

    const items: SearchListItem[] = [];
    if (categoryResults.length > 0) {
      items.push({
        type: 'header',
        key: 'header-categories',
        title: `الفئات (${categoryResults.length})`,
      });
      for (const category of categoryResults) {
        items.push({ type: 'category', key: `cat-${category}`, category });
      }
    }
    if (zekrResults.length > 0) {
      items.push({
        type: 'header',
        key: 'header-zekr',
        title: `الأذكار (${zekrResults.length}${
          zekrResults.length >= ZEKR_RESULT_LIMIT
            ? ` — عرض أول ${ZEKR_RESULT_LIMIT} نتيجة`
            : ''
        })`,
      });
      for (const result of zekrResults) {
        items.push({ type: 'zekr', key: `zekr-${result.id}`, result });
      }
    }
    return items;
  }, [trimmedQuery, categoryResults, zekrResults, allCategories]);

  const hasResults = categoryResults.length > 0 || zekrResults.length > 0;

  const handleClearQuery = useCallback(() => {
    setQuery('');
  }, []);

  const renderItem = useCallback(({ item }: { item: SearchListItem }) => {
    if (item.type === 'header') {
      return <Text style={styles.sectionTitle}>{item.title}</Text>;
    }
    if (item.type === 'category') {
      return (
        <CategoryCard
          category={item.category}
          groupColor={
            getGroupByCategory(item.category)?.color ?? colors.primary
          }
        />
      );
    }
    return <SearchZekrCard result={item.result} />;
  }, [colors.primary]);

  const keyExtractor = useCallback((item: SearchListItem) => item.key, []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* ─── حقل البحث ─── */}
      <View style={[styles.searchBar, glassStyles.glassPanel]}>
        <Ionicons
          name="search-outline"
          size={22}
          color={colors.secondary}
        />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="ابحث عن ذكر أو فئة…"
          placeholderTextColor={colors.textSecondary}
          textAlign="right"
          autoFocus={true}
          returnKeyType="search"
          clearButtonMode="never"
          accessible={true}
          accessibilityLabel="حقل البحث"
        />
        {query.length > 0 && (
          <Pressable
            onPress={handleClearQuery}
            hitSlop={10}
            accessible={true}
            accessibilityLabel="مسح البحث"
            accessibilityRole="button"
          >
            <Ionicons
              name="close-circle"
              size={22}
              color={colors.textSecondary}
            />
          </Pressable>
        )}
      </View>

      {/* ─── النتائج / الحالة الفارغة ─── */}
      {trimmedQuery.length > 0 && !hasResults ? (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="search-outline"
            size={64}
            color={colors.textSecondary}
          />
          <Text style={styles.emptyTitle}>لا توجد نتائج مطابقة</Text>
          <Text style={styles.emptySubtitle}>
            جرّب كلمة أخرى، أو ابحث بدون تشكيل — مثلاً: الصباح، النوم،
            الاستغفار
          </Text>
        </View>
      ) : (
        <FlashList
          data={listItems}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </SafeAreaView>
  );
};

export default SearchScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
    paddingVertical: spacing.xs,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textHighlight,
    textAlign: 'right',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  emptyTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
