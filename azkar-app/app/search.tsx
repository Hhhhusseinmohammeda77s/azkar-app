// app/search.tsx
// شاشة البحث — فئات (135) + نصوص الأذكار (345)، بدون تشكيل
// نتائج مرتبة حسب اللحظة (الورد المستحق أولًا)
// النقر على نتيجة يفتح الفئة عند الذكر نفسه عبر highlight param
// سجل محلي اختياري لآخر 5 عمليات بحث (على الجهاز فقط، بمسح بنقرة)
// حالة لا-نتائج مفيدة مع اقتراحات ورابط فئة

import React, { useMemo, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { createMMKV } from 'react-native-mmkv';
import { loadOwnedValue, saveOwnedValue } from '@/utils/localOwnerStorage';
import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getGroupByCategory } from '@/constants/groups';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { getAllCategories } from '@/utils/athkarHelpers';
import { useMomentClock, useMomentSettings } from '@/utils/moments';
import {
  searchCategories,
  searchZekrText,
  type ZekrSearchResult,
  getSearchMoment,
  getDueCategory,
  sortByMoment,
  normalizeArabic,
} from '@/utils/searchHelpers';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { SearchZekrCard } from '@/components/ui/SearchZekrCard';
import { pluralize } from '@/utils/pluralize';

// ─── MMKV Storage for search history ─────────────────────────────
// BH2-10: owner-scoped like favorites/custom data — account B must not see
// account A's search terms. loadOwnedValue migrates the legacy plain key.
const searchHistoryStorage = createMMKV({ id: 'search-history-storage' });
export const SEARCH_HISTORY_KEY = 'searchHistory';
const MAX_HISTORY = 5;

const loadSearchHistory = (): string[] => {
  try {
    const stored = loadOwnedValue<string[]>(searchHistoryStorage, SEARCH_HISTORY_KEY, []);
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

const saveSearchHistory = (history: string[]) => {
  try {
    saveOwnedValue(searchHistoryStorage, SEARCH_HISTORY_KEY, history);
  } catch {
    // Ignore errors
  }
};

// ─── عناصر القائمة الموحدة ─────────────────────────────────────

type SearchListItem =
  | { type: 'header'; key: string; title: string }
  | { type: 'category'; key: string; category: string }
  | { type: 'zekr'; key: string; result: ZekrSearchResult };

const ZEKR_RESULT_LIMIT = 50;

const SearchScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const customAthkar = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);

  const [query, setQuery] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

  // Load search history on mount
  useEffect(() => {
    setSearchHistory(loadSearchHistory());
  }, []);

  const trimmedQuery = query.trim();
  const now = useMomentClock();
  useMomentSettings();
  const currentMoment = getSearchMoment(now);

  // ─── النتائج — تُحسب فقط عند تغير الاستعلام ────────────────
  const { categoryResults, zekrResults, allCategories } = useMemo(() => {
    if (trimmedQuery.length === 0) {
      return {
        categoryResults: [] as string[],
        zekrResults: [] as ZekrSearchResult[],
        allCategories: Array.from(new Set([
          ...getAllCategories(),
          ...Object.entries(customAthkar).filter(([id]) => !deletedAthkar[id]).map(([, zekr]) => zekr.category),
        ])),
      };
    }
    const rawZekrResults = searchZekrText(trimmedQuery, Number.MAX_SAFE_INTEGER, {
      customAthkar,
      editedAthkar,
      deletedAthkar,
    });
    // Sort zekr results by moment (current ward first)
    const sortedZekrResults = sortByMoment(rawZekrResults, currentMoment).slice(0, ZEKR_RESULT_LIMIT);
    return {
      categoryResults: searchCategories(trimmedQuery, { customAthkar, deletedAthkar }),
      zekrResults: sortedZekrResults,
      allCategories: [] as string[],
    };
  }, [trimmedQuery, customAthkar, editedAthkar, deletedAthkar, currentMoment]);

  // ─── بناء عناصر القائمة: عناوين أقسام + نتائج ──────────────
  const listItems = useMemo<SearchListItem[]>(() => {
    if (trimmedQuery.length === 0) {
      return [
        {
          type: 'header',
          key: 'header-history',
          title: searchHistory.length > 0 ? 'سجل البحث' : 'كل الفئات — اكتب كلمة للبحث في نصوص الأذكار',
        },
        ...searchHistory.slice(0, MAX_HISTORY).map((term, index) => ({
          type: 'header' as const,
          key: `history-${index}`,
          title: term,
        })),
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
  }, [trimmedQuery, categoryResults, zekrResults, allCategories, searchHistory]);

  const hasResults = categoryResults.length > 0 || zekrResults.length > 0;
  const dueCategory = getDueCategory(currentMoment);

  const handleClearQuery = useCallback(() => {
    setQuery('');
  }, []);

  const saveToHistory = useCallback((term: string) => {
    const normalized = term.trim();
    if (!normalized) return;
    const newHistory = [
      normalized,
      ...searchHistory.filter((t) => t !== normalized),
    ].slice(0, MAX_HISTORY);
    setSearchHistory(newHistory);
    saveSearchHistory(newHistory);
  }, [searchHistory]);

  const clearHistory = useCallback(() => {
    setSearchHistory([]);
    saveSearchHistory([]);
  }, []);

  const handleHistoryPress = useCallback((term: string) => {
    setQuery(term);
    saveToHistory(term);
  }, [saveToHistory]);

  const handleZekrPress = useCallback((result: ZekrSearchResult) => {
    saveToHistory(trimmedQuery);
    // Navigate with highlight param (Stream C contract)
    router.push({
      pathname: `/athkar/${encodeURIComponent(result.category)}`,
      params: { highlight: result.id },
    });
  }, [router, trimmedQuery, saveToHistory]);

  const handleCategoryPress = useCallback((category: string) => {
    saveToHistory(trimmedQuery);
    router.push(`/athkar/${encodeURIComponent(category)}`);
  }, [router, trimmedQuery, saveToHistory]);

  const renderItem = useCallback(({ item }: { item: SearchListItem }) => {
    if (item.type === 'header') {
      if (item.key.startsWith('history-') && trimmedQuery.length === 0) {
        return (
          <Pressable
            onPress={() => handleHistoryPress(item.title)}
            style={({ pressed }) => [
              styles.historyItem,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityLabel={`ابحث عن: ${item.title}`}
            accessibilityRole="button"
          >
            <View style={styles.historyRow}>
              <Ionicons accessible={false} name="time-outline" size={20} color={colors.textSecondary} />
              <Text style={styles.historyText}>{item.title}</Text>
              <Ionicons accessible={false}
                name="chevron-back-outline"
                size={20}
                color={colors.textSecondary}
              />
            </View>
          </Pressable>
        );
      }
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
    return (
      <SearchZekrCard
        result={item.result}
        onPress={() => handleZekrPress(item.result)}
        dueCategory={dueCategory ?? undefined}
      />
    );
  }, [
    colors.primary,
    trimmedQuery,
    handleHistoryPress,
    handleZekrPress,
    handleCategoryPress,
    dueCategory,
  ]);

  const keyExtractor = useCallback((item: SearchListItem) => item.key, []);

  // No-results state with suggestions
  const noResultsSuggestions = useMemo(() => {
    if (!trimmedQuery || hasResults) return [];
    const suggestions: string[] = [];
    // Add category suggestions based on partial matches
    const allCats = getAllCategories();
    for (const cat of allCats) {
      if (normalizeArabic(cat).includes(normalizeArabic(trimmedQuery))) {
        suggestions.push(cat);
      }
    }
    return suggestions.slice(0, 3);
  }, [trimmedQuery, hasResults]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* ─── حقل البحث ─── */}
      <View style={[styles.searchBar, glassStyles.glassPanel]}>
        <Ionicons accessible={false}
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
          autoFocus={false}
          returnKeyType="search"
          clearButtonMode="never"
          accessible={true}
          accessibilityLabel="حقل البحث"
        />
        {query.length > 0 && (
          <Pressable
            onPress={handleClearQuery}
            style={({ pressed }) => [styles.clearQueryButton, pressed && { opacity: 0.7 }]}
            accessible={true}
            accessibilityLabel="مسح البحث"
            accessibilityRole="button"
          >
            <Ionicons accessible={false}
              name="close-circle"
              size={22}
              color={colors.textSecondary}
            />
          </Pressable>
        )}
      </View>

      {/* ─── النتائج / الحالة الفارغة ─── */}
      {trimmedQuery.length > 0 && !hasResults ? (
        <ScrollView contentContainerStyle={styles.emptyContainer} keyboardShouldPersistTaps="handled">
          <Ionicons accessible={false}
            name="search-outline"
            size={64}
            color={colors.textSecondary}
          />
          <Text style={styles.emptyTitle}>لا توجد نتائج لـ «{trimmedQuery}»</Text>
          <Text style={styles.emptySubtitle}>
            جرّب كلمة أقصر، أو ابحث بدون تشكيل
          </Text>
          {noResultsSuggestions.length > 0 && (
            <View style={styles.suggestionsContainer}>
              <Text style={styles.suggestionsTitle}>فئات مقترحة:</Text>
              {noResultsSuggestions.map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => handleCategoryPress(cat)}
                  style={styles.suggestionButton}
                  accessibilityLabel={`ابحث في فئة: ${cat}`}
                  accessibilityRole="button"
                >
                  <Text style={styles.suggestionText}>{cat}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {noResultsSuggestions.length === 0 && (
            <Pressable
              onPress={() => handleCategoryPress('أذكار الصباح')}
              accessibilityRole="button"
              accessibilityLabel="فتح فئة أذكار الصباح"
              style={styles.morningLink}
            >
              <Text style={styles.morningLinkText}>تصفح أذكار الصباح</Text>
            </Pressable>
          )}
        </ScrollView>
      ) : (
        <FlashList
          data={listItems}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            searchHistory.length > 0 && trimmedQuery.length === 0 ? (
              <Pressable
                onPress={clearHistory}
                style={styles.clearHistoryButton}
                accessibilityLabel="مسح سجل البحث"
                accessibilityRole="button"
              >
                <Text style={styles.clearHistoryText}>مسح السجل</Text>
              </Pressable>
            ) : null
          }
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
  clearQueryButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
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
    textAlign: 'auto',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  emptyContainer: {
    flexGrow: 1,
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
  historyItem: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHighlight,
    marginBottom: spacing.xs,
    marginHorizontal: spacing.lg,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  historyText: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  suggestionsContainer: {
    marginTop: spacing.lg,
    width: '100%',
    paddingHorizontal: spacing.lg,
  },
  suggestionsTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
    marginBottom: spacing.sm,
  },
  suggestionButton: {
    padding: spacing.md,
    marginBottom: spacing.xs,
    backgroundColor: colors.surfaceHighlight,
    borderRadius: radius.md,
  },
  suggestionText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  morningLink: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  morningLinkText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.primary,
    textAlign: 'center',
  },
  clearHistoryButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignSelf: 'center',
  },
  clearHistoryText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
});
