// app/group/[groupId].tsx
// قائمة الفئات داخل المجموعة

import React, { useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getGroupById } from '@/constants/groups';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { pluralize } from '@/utils/pluralize';
import type { GroupId } from '@/constants/groups';

const GroupScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const goHome = useCallback(() => router.replace('/'), [router]);

  const group = useMemo(
    () => getGroupById(groupId as GroupId),
    [groupId]
  );

  // تعيين عنوان الشاشة
  React.useEffect(() => {
    if (group) {
      navigation.setOptions({
        title: group.title,
      });
    }
  }, [group, navigation]);

  const renderItem = useCallback(
    ({ item }: { item: string }) => (
      <CategoryCard
        category={item}
        groupColor={group?.color ?? colors.primary}
      />
    ),
    [group?.color, colors.primary]
  );

  const keyExtractor = useCallback(
    (item: string, index: number) => `${item}-${index}`,
    []
  );

  if (!group) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>المجموعة غير موجودة</Text>
          <Pressable style={styles.homeButton} onPress={goHome} accessibilityRole="button">
            <Text style={styles.homeButtonText}>العودة إلى الرئيسية</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* عدد الفئات */}
      <View style={styles.headerInfo}>
        <Text style={styles.categoryCount}>
          {pluralize(group.categories.length, {
            one: 'فئة',
            two: 'فئتان',
            few: 'فئات',
            many: 'فئة',
          })}
        </Text>
      </View>

      {/* قائمة الفئات */}
      <FlashList
        data={group.categories as unknown as string[]}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
};

export default GroupScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerInfo: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  categoryCount: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeButton: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  homeButtonText: {
    color: colors.background,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
  },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
