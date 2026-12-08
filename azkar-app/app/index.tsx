// app/index.tsx
// الشاشة الرئيسية — 6 بطاقات مجموعات + بانر الإشعارات

import React, { useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing, typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { ATHKAR_GROUPS } from '@/constants/groups';
import { GroupCard } from '@/components/ui/GroupCard';
import { NotificationBanner } from '@/components/ui/NotificationBanner';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { StreakWidget } from '@/components/ui/StreakWidget';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { getGroupCompletionRatio } from '@/utils/athkarHelpers';

const HomeScreen = () => {
  const { colors, glows, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const dailyProgress = useTasbeehStore((state) => state.dailyProgress);

  // حساب التقدم الإجمالي لورد اليوم (أذكار محددة فقط)
  const overallProgress = useMemo(() => {
    const dailyWardCategories = [
      'أذكار الصباح',
      'أذكار المساء',
    ];

    return getGroupCompletionRatio(dailyWardCategories, dailyProgress);
  }, [dailyProgress]);

  // حساب تقدم كل مجموعة
  const groupProgressMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const group of ATHKAR_GROUPS) {
      map[group.id] = getGroupCompletionRatio(
        group.categories,
        dailyProgress
      );
    }
    return map;
  }, [dailyProgress]);

  const handleSettingsPress = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const handleSearchPress = useCallback(() => {
    router.push('/search');
  }, [router]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen 
        options={{
          headerLeft: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Pressable 
                onPress={() => router.push('/favorites')}
                style={({ pressed }) => [
                  { marginLeft: spacing.md, padding: spacing.xs },
                  pressed && { opacity: 0.7 }
                ]}
                hitSlop={15}
              >
                <Ionicons name="star" size={24} color={colors.secondary} style={glows.secondary} />
              </Pressable>
              <Pressable 
                onPress={() => router.push('/dashboard')}
                style={({ pressed }) => [
                  { padding: spacing.xs },
                  pressed && { opacity: 0.7 }
                ]}
                hitSlop={15}
              >
                <Ionicons name="bar-chart-outline" size={22} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={handleSearchPress}
                style={({ pressed }) => [
                  { padding: spacing.xs },
                  pressed && { opacity: 0.7 }
                ]}
                hitSlop={15}
                accessible={true}
                accessibilityLabel="البحث"
                accessibilityRole="button"
              >
                <Ionicons name="search-outline" size={22} color={colors.secondary} />
              </Pressable>
            </View>
          )
        }}
      />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* بانر الإشعارات */}
        <NotificationBanner />

        {/* شريط البحث — يفتح شاشة البحث */}
        <Pressable
          onPress={handleSearchPress}
          style={({ pressed }) => [
            styles.searchBar,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessible={true}
          accessibilityLabel="ابحث عن ذكر أو فئة"
          accessibilityRole="button"
        >
          <Ionicons
            name="search-outline"
            size={20}
            color={colors.secondary}
          />
          <Text style={styles.searchPlaceholder}>ابحث عن ذكر أو فئة…</Text>
        </Pressable>

        {/* مؤشر التقدم الإجمالي */}
        <View style={[styles.overallProgressContainer, glassStyles.glassPanelLg]}>
          <View style={styles.overallTextContainer}>
            <Text style={styles.overallTitle}>ورد اليوم</Text>
            <Text style={styles.overallSubtitle}>
              {overallProgress >= 1
                ? 'ما شاء الله، أتممت وردك اليومي'
                : 'واصل المحافظة على أذكارك'}
            </Text>
          </View>
          <ProgressRing
            progress={overallProgress}
            size={100}
            strokeWidth={6}
            showPercentage={true}
          />
        </View>

        {/* ويدجت السلسلة */}
        <StreakWidget />

        {/* شبكة المجموعات */}
        <View style={styles.gridContainer}>
          {ATHKAR_GROUPS.map((group, index) => (
            <GroupCard
              key={group.id}
              id={group.id}
              title={group.title}
              icon={group.icon}
              categoryCount={group.categories.length}
              progress={groupProgressMap[group.id] ?? 0}
              index={index}
            />
          ))}
        </View>

        <Pressable
          onPress={handleSettingsPress}
          style={({ pressed }) => [
            styles.settingsButton,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessible={true}
          accessibilityLabel="الإعدادات"
          accessibilityRole="button"
        >
          <Ionicons
            name="settings-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.settingsText}>الإعدادات</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

export default HomeScreen;

const createScreenStyles = (colors: ReturnType<typeof useAppTheme>['colors']) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  overallProgressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  overallTextContainer: {
    flex: 1,
    marginLeft: spacing.md,
  },
  overallTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    lineHeight: typography.sizes.xl * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
    marginBottom: spacing.xs,
  },
  overallSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  settingsText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
    marginRight: spacing.sm,
  },
});
