// app/(tabs)/_layout.tsx
// Wave 1 tabs: Now, Stats, Settings. Library added in Wave 2.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

// شريط تبويبات مخصص: الشريط الافتراضي كان يقصّ ملصقات Cairo سفليًا
// (قياس الجولة: ارتفاع الملصق ٩px مقابل محتوى ٢٣px) ولم يحلّه lineHeight
// وحده، لأن حاوية الشريط الافتراضية توزّع الارتفاع الثابت بين الأيقونة
// والملصق والحشوات فتنكمش خانة النص. هنا كل خانة بارتفاع صريح لا ينكمش:
// أيقونة ٢٤ + فجوة ٢ + ملصق بارتفاع سطره المحسوب + حشوتان، وارتفاع
// الشريط مجموعها + inset سفلي — فلا خانة تُسحق مهما كان خط النظام.
// سقف خط الملصق ١٫٣ ككروم القارئ، والارتفاع يُحسب على السقف نفسه.
const LABEL_FONT_SIZE = typography.sizes.sm; // 14
const LABEL_LINE_HEIGHT = 20;
const LABEL_FONT_CAP = 1.3;
const ICON_SIZE = 24;
const BAR_PADDING = 8;

type TabBarRoute = { key: string; name: string };
type TabBarProps = {
  state: { index: number; routes: TabBarRoute[] };
  descriptors: Record<string, { options: Record<string, unknown> }>;
  navigation: {
    emit: (event: { type: string; target: string; canPreventDefault?: boolean }) => { defaultPrevented: boolean };
    navigate: (name: string) => void;
  };
  insets: { bottom: number };
};

function CustomTabBar({ state, descriptors, navigation, insets, colors, fontScale }: TabBarProps & { colors: Colors; fontScale: number }) {
  const effectiveScale = Math.min(fontScale, LABEL_FONT_CAP);
  // +4: هامش هبوط حروف Cairo أسفل خط الأساس داخل خانة الملصق.
  const labelHeight = Math.ceil(LABEL_LINE_HEIGHT * effectiveScale) + 4;
  const barHeight = BAR_PADDING + ICON_SIZE + 2 + labelHeight + BAR_PADDING + insets.bottom;

  return (
    <View
      style={[
        styles.bar,
        {
          height: barHeight,
          paddingBottom: insets.bottom + BAR_PADDING,
          backgroundColor: colors.background,
          borderTopColor: colors.neutralDivider,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key] ?? { options: {} };
        const focused = state.index === index;
        const label = typeof options.title === 'string' ? options.title : route.name;
        const color = focused
          ? (options.tabBarActiveTintColor as string | undefined) ?? colors.primary
          : (options.tabBarInactiveTintColor as string | undefined) ?? colors.textSecondary;
        const renderIcon = options.tabBarIcon as
          | ((props: { focused: boolean; color: string; size: number }) => React.ReactNode)
          | undefined;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        const onLongPress = () => {
          navigation.emit({ type: 'tabLongPress', target: route.key });
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
          >
            <View style={styles.iconSlot}>{renderIcon?.({ focused, color, size: ICON_SIZE })}</View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={LABEL_FONT_CAP}
              style={[styles.label, { color, height: labelHeight }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: BAR_PADDING,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 2,
    minWidth: 0,
  },
  itemPressed: { opacity: 0.7 },
  iconSlot: { height: ICON_SIZE, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  label: {
    fontFamily: typography.fonts.ui,
    fontSize: LABEL_FONT_SIZE,
    lineHeight: LABEL_LINE_HEIGHT,
    includeFontPadding: false,
    flexShrink: 0,
    textAlign: 'center',
  },
});

export default function TabsLayout() {
  const { colors, fontScale } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      backBehavior="firstRoute"
      tabBar={(props) => (
        <CustomTabBar
          {...(props as unknown as TabBarProps)}
          insets={insets}
          colors={colors}
          fontScale={fontScale}
        />
      )}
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
