// app/(tabs)/_layout.tsx
// Wave 1 tabs: Now, Stats, Settings. Library added in Wave 2.

import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

export default function TabsLayout() {
  const { colors } = useAppTheme();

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
