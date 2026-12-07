// app/group/[groupId].tsx
// قائمة الفئات داخل المجموعة

import React, { useMemo, useCallback } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '@/constants/theme';
import { getGroupById } from '@/constants/groups';
import { CategoryCard } from '@/components/ui/CategoryCard';
import type { GroupId } from '@/constants/groups';

const GroupScreen = () => {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const navigation = useNavigation();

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
    [group?.color]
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
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* عدد الفئات */}
      <View style={styles.headerInfo}>
        <Text style={styles.categoryCount}>
          {group.categories.length} فئة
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

const styles = StyleSheet.create({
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
    textAlign: 'right',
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
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
