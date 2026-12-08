import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { getFavoriteAthkar } from '@/utils/athkarHelpers';
import { AthkarCard } from '@/components/features/AthkarCard';
import { spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { ZekrWithProgress } from '@/types/athkar';

export default function FavoritesScreen() {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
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

  const renderEmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="star-outline" size={64} color={colors.surfaceHighlight} />
      <Text style={styles.emptyText}>لم تقم بإضافة أذكار للمفضلة بعد</Text>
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
  },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});
