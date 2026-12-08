// components/ui/NotificationBanner.tsx
// بانر طلب تفعيل الإشعارات

import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createMMKV } from 'react-native-mmkv';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { requestNotificationPermission } from '@/hooks/useNotifications';
import { useSettingsStore } from '@/store/useSettingsStore';

const bannerStorage = createMMKV({ id: 'banner-storage' });

export const NotificationBanner: React.FC = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [isVisible, setIsVisible] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const rescheduleAllNotifications = useSettingsStore(
    (state) => state.rescheduleAllNotifications
  );

  useEffect(() => {
    const wasDismissed = bannerStorage.getBoolean('bannerDismissed');
    if (!wasDismissed) {
      setIsVisible(true);
    }
  }, []);

  const handleEnable = useCallback(async () => {
    const granted = await requestNotificationPermission();
    if (granted) {
      await rescheduleAllNotifications();
    }
    bannerStorage.set('bannerDismissed', true);
    setIsDismissed(true);
    setIsVisible(false);
  }, [rescheduleAllNotifications]);

  const handleDismiss = useCallback(() => {
    bannerStorage.set('bannerDismissed', true);
    setIsDismissed(true);
    setIsVisible(false);
  }, []);

  if (!isVisible || isDismissed) return null;

  return (
    <View style={styles.banner}>
      <View style={styles.content}>
        <Ionicons
          name="notifications-outline"
          size={24}
          color={colors.primary}
          style={styles.icon}
        />
        <Text style={styles.text}>
          قم بتفعيل التنبيهات للحفاظ على وردك اليومي
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={handleEnable}
          style={styles.enableButton}
          accessible={true}
          accessibilityLabel="تفعيل التنبيهات"
          accessibilityRole="button"
        >
          <Text style={styles.enableText}>تفعيل</Text>
        </Pressable>

        <Pressable
          onPress={handleDismiss}
          style={styles.dismissButton}
          accessible={true}
          accessibilityLabel="إغلاق البانر"
          accessibilityRole="button"
        >
          <Ionicons
            name="close-outline"
            size={20}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>
    </View>
  );
};

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  banner: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    flex: 1,
    flexDirection: 'row-reverse',
    alignItems: 'center',
  },
  icon: {
    marginLeft: spacing.sm,
  },
  text: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  enableButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  enableText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.background,
    textAlign: 'center',
  },
  dismissButton: {
    padding: spacing.xs,
    marginRight: spacing.xs,
  },
});
