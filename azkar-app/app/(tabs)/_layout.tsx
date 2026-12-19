// app/(tabs)/_layout.tsx
// Wave 1 tabs: Now, Stats, Settings. Library added in Wave 2.

import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

export default function TabsLayout() {
  const { colors, fontScale } = useAppTheme();
  const insets = useSafeAreaInsets();
  // React Navigation's default bar is a fixed 49dp + inset, which clips tab
  // labels at large system font (owner screenshot). Grow the bar with the
  // font scale; include the bottom inset explicitly because setting height
  // disables the automatic one.
  // Calculate height directly: icon(24) + gap(4) + labelLineHeight(at current fontScale)
  // + verticalPadding*2 (top+bottom), minimum 58. No double fontScale multiplication.
  const labelFontSize = typography.sizes.sm * fontScale;
  const labelLineHeight = labelFontSize * typography.lineHeights.ui;
  // Dynamic padding: scale with font but keep minimum touch targets
  const verticalPadding = Math.max(8, Math.round(6 * fontScale));
  // Total content height needed — use ceil to guarantee label never clips
  const contentHeight = 24 + 4 + labelLineHeight + verticalPadding * 2;
  const tabBarHeight = Math.ceil(Math.max(58, contentHeight)) + insets.bottom;

  return (
    <Tabs
      backBehavior="firstRoute"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          fontFamily: typography.fonts.uiBold,
          fontSize: typography.sizes.lg,
        },
        headerTitleAlign: 'center',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.neutralDivider,
          height: tabBarHeight,
          paddingBottom: insets.bottom + verticalPadding,
          paddingTop: verticalPadding,
        },
        tabBarLabelStyle: {
          fontFamily: typography.fonts.ui,
          fontSize: typography.sizes.sm,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'الآن',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons accessible={false} name={focused ? 'time' : 'time-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'المكتبة',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons accessible={false} name={focused ? 'library' : 'library-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'إحصاءات',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons accessible={false} name={focused ? 'bar-chart' : 'bar-chart-outline'} size={24} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'الإعدادات',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons accessible={false} name={focused ? 'settings' : 'settings-outline'} size={24} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
