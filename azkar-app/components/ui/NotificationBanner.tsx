// components/ui/NotificationBanner.tsx
// بانر طلب تفعيل الإشعارات

import React, { useState, useCallback, useEffect } from 'react';
import { AppState, Linking, View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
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
  const notifications = useSettingsStore((state) => state.notifications);
  const reminderEnabled = notifications.morningEnabled || notifications.eveningEnabled ||
    notifications.sleepEnabled || notifications.fridayEnabled;
  const rescheduleAllNotifications = useSettingsStore(
    (state) => state.rescheduleAllNotifications
  );

  useEffect(() => {
    setIsVisible(false);
    if (!reminderEnabled || isDismissed || bannerStorage.getBoolean('bannerDismissed')) return;

    let revision = 0;
    const checkPermission = async () => {
      const currentRevision = ++revision;
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (currentRevision === revision) {
          setIsVisible(status !== 'granted' && !bannerStorage.getBoolean('bannerDismissed'));
        }
      } catch {
        if (currentRevision === revision) setIsVisible(false);
      }
    };

    void checkPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkPermission();
      } else {
        revision++;
        setIsVisible(false);
      }
    });
    return () => {
      revision++;
      subscription.remove();
    };
  }, [isDismissed, reminderEnabled]);

  const handleDismiss = useCallback(() => {
    bannerStorage.set('bannerDismissed', true);
    setIsDismissed(true);
    setIsVisible(false);
  }, []);

  const handleEnable = useCallback(async () => {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'denied') {
      await Linking.openSettings();
      // The settings screen reconciles permission when the user returns.
      handleDismiss();
      return;
    }
    const granted = status === 'granted' || await requestNotificationPermission();
    handleDismiss();
    if (granted) {
      await rescheduleAllNotifications();
    }
  }, [handleDismiss, rescheduleAllNotifications]);

  if (!isVisible || isDismissed || !reminderEnabled) return null;

  return (
    <View style={styles.banner}>
      <View style={styles.content}>
        <Ionicons accessible={false}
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
          <Ionicons accessible={false}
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
    textAlign: 'auto',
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
    // R3-02: 48dp minimum touch target (WCAG 2.2 AA / Material 3 / HIG).
    minHeight: 48,
    justifyContent: 'center',
  },
  enableText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.background,
    textAlign: 'center',
  },
  dismissButton: {
    // R3-02: 48dp minimum touch target; the close glyph stays centered.
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
});
