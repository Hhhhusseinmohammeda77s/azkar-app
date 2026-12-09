import React, { useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { getFavoriteAthkar } from '@/utils/athkarHelpers';
import { AthkarCard } from '@/components/features/AthkarCard';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ZekrWithProgress } from '@/types/athkar';

export default function FavoritesScreen() {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const favorites = usePreferenceStore((s) => s.favorites);
  const dailyProgress = useTasbeehStore((s) => s.dailyProgress);
  const customAthkar = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);

  const favoriteAthkar = useMemo(
    () => getFavoriteAthkar(
      favorites,
      dailyProgress,
      { customAthkar, editedAthkar, deletedAthkar }
    ),
    [favorites, dailyProgress, customAthkar, editedAthkar, deletedAthkar]
  );

  const renderItem = ({ item }: { item: ZekrWithProgress }) => (
    <AthkarCard zekr={item} />
  );

  const handleBrowseLibrary = useCallback(() => {
    router.push('/library');
  }, [router]);

  const renderEmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <Ionicons accessible={false} name="star-outline" size={64} color={colors.surfaceHighlight} />
      <Text style={styles.emptyText}>لا أذكار محفوظة بعد</Text>
      <View style={styles.emptyInstruction}>
        <Text style={styles.emptySubtitle}>انقر</Text>
        <Ionicons accessible={false} name="star" size={20} color={colors.secondary} />
        <Text style={styles.emptySubtitle}>على أي ذكر لحفظه هنا</Text>
      </View>
      <Pressable
        onPress={handleBrowseLibrary}
        style={styles.browseButton}
        accessibilityLabel="تصفح المكتبة"
        accessibilityRole="button"
      >
        <Text style={styles.browseButtonText}>تصفح المكتبة</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'المفضلة' }} />
      <FlashList
        data={favoriteAthkar}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={renderEmptyComponent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  emptyInstruction: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
  },
  browseButton: {
    minHeight: 48,
    justifyContent: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  browseButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.onAccent,
    textAlign: 'center',
  },
});
