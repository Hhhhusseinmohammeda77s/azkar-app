// app/(tabs)/library.tsx
// المكتبة — كل المجموعات بترتيبها الثابت، مع إبراز الورد المستحق

import React, { useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ATHKAR_GROUPS } from '@/constants/groups';
import { GroupCard } from '@/components/ui/GroupCard';
import { useAppTheme } from '@/hooks/useAppTheme';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { getDueGroupId, getMomentLabel, getSearchMoment } from '@/utils/searchHelpers';
import { useMomentClock, useMomentSettings } from '@/utils/moments';

const LibraryScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const now = useMomentClock();
  useMomentSettings();
  const currentMoment = getSearchMoment(now);
  const dueGroupId = getDueGroupId(currentMoment);

  const handleSearch = useCallback(() => router.push('/search'), [router]);
  const handleFavorites = useCallback(() => router.push('/favorites'), [router]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'المكتبة' }} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={handleSearch}
          style={({ pressed }) => [
            styles.searchBar,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityLabel="ابحث عن ذكر أو فئة"
          accessibilityRole="button"
        >
          <Ionicons accessible={false} name="search-outline" size={22} color={colors.secondary} />
          <Text style={styles.searchText}>ابحث عن ذكر أو فئة…</Text>
        </Pressable>

        <Pressable
          onPress={handleFavorites}
          style={({ pressed }) => [
            styles.favoritesCard,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityLabel="فتح الأذكار المفضلة"
          accessibilityRole="button"
        >
          <View style={styles.favoriteIcon}>
            <Ionicons accessible={false} name="star" size={22} color={colors.secondary} />
          </View>
          <View style={styles.favoriteTextContainer}>
            <Text style={styles.sectionTitle}>المفضلة</Text>
            <Text style={styles.favoriteSubtitle}>أذكارك المحفوظة في مكان واحد</Text>
          </View>
          <Ionicons accessible={false} name="chevron-back-outline" size={20} color={colors.textSecondary} />
        </Pressable>

        <View style={styles.headingRow}>
          <Text style={styles.sectionTitle}>كل المجموعات</Text>
          <Text style={styles.momentText}>{getMomentLabel(currentMoment)}</Text>
        </View>
        <View style={styles.grid}>
          {ATHKAR_GROUPS.map((group, index) => (
            <GroupCard
              key={group.id}
              id={group.id}
              title={group.title}
              icon={group.icon}
              categoryCount={group.categories.length}
              categories={group.categories}
              index={index}
              isDue={group.id === dueGroupId}
              progress={0}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default LibraryScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  searchText: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  favoritesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: spacing.md,
  },
  favoriteIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.secondarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteTextContainer: {
    flex: 1,
  },
  favoriteSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  momentText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
});
