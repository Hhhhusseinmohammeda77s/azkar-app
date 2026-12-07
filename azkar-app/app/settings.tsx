// app/settings.tsx
import React, { useCallback, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Switch, Pressable, TextInput, Alert, Platform, ActivityIndicator,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, interpolateColor } from 'react-native-reanimated';
import { colors, spacing, radius, typography, glows } from '@/constants/theme';
import { glassStyles } from '@/utils/glassStyles';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useStreakStore } from '@/store/useStreakStore';
import { requestNotificationPermission } from '@/hooks/useNotifications';
import type { NotificationSettings } from '@/types/athkar';
import { useAuthStore } from '@/store/useAuthStore';

// ─── مكون اختيار الوقت ──────────────────────────
interface TimePickerInputProps {
  hour: number;
  minute: number;
  onChangeTime: (hour: number, minute: number) => void;
  enabled: boolean;
}

const TimePickerInput: React.FC<TimePickerInputProps> = React.memo(
  ({ hour, minute, onChangeTime, enabled }) => {
    const isPm = hour >= 12;
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const formattedTime = `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const [text, setText] = useState(formattedTime);

    // مزامنة النص الداخلي عند تغير الوقت خارجياً
    useEffect(() => {
      setText(formattedTime);
    }, [formattedTime]);

    const handleEndEditing = useCallback(() => {
      const match = text.match(/^(\d{1,2}):(\d{2})$/);
      if (match) {
        const hVal = parseInt(match[1], 10);
        const mVal = parseInt(match[2], 10);
        if (hVal >= 1 && hVal <= 12 && mVal >= 0 && mVal <= 59) {
          // التحويل إلى نظام 24 ساعة
          let h24 = hVal;
          if (isPm) {
            if (h24 !== 12) h24 += 12;
          } else {
            if (h24 === 12) h24 = 0;
          }
          onChangeTime(h24, mVal);
          return;
        }
      }
      setText(formattedTime);
    }, [text, formattedTime, isPm, onChangeTime]);

    const toggleAmPm = useCallback(() => {
      if (!enabled) return;
      let newHour = hour;
      if (isPm) {
        newHour = hour - 12;
      } else {
        newHour = hour + 12;
      }
      onChangeTime(newHour, minute);
    }, [hour, minute, isPm, enabled, onChangeTime]);

    return (
      <View style={styles.timePickerContainer}>
        <TextInput
          style={[styles.timeInput, !enabled && styles.timeInputDisabled]}
          value={text}
          onChangeText={setText}
          onEndEditing={handleEndEditing}
          keyboardType="numbers-and-punctuation"
          editable={enabled}
          placeholder="12:00"
          placeholderTextColor={colors.textSecondary}
          textAlign="center"
          maxLength={5}
        />
        <Pressable
          style={[
            styles.ampmButton,
            !enabled && styles.ampmButtonDisabled,
            isPm ? styles.ampmButtonPm : styles.ampmButtonAm,
          ]}
          onPress={toggleAmPm}
          disabled={!enabled}
        >
          <Text style={styles.ampmText}>{isPm ? 'م' : 'ص'}</Text>
        </Pressable>
      </View>
    );
  }
);
TimePickerInput.displayName = 'TimePickerInput';

// ─── مكون صف الإشعار ─────────────────────────────────────────
interface NotificationRowProps {
  title: string;
  icon: string;
  enabledKey: keyof NotificationSettings;
  hourKey: keyof NotificationSettings;
  minuteKey: keyof NotificationSettings;
}

const NotificationRow: React.FC<NotificationRowProps> = React.memo(
  ({ title, icon, enabledKey, hourKey, minuteKey }) => {
    const notifications = useSettingsStore((s) => s.notifications);
    const updateSetting = useSettingsStore((s) => s.updateNotificationSetting);
    const reschedule = useSettingsStore((s) => s.rescheduleAllNotifications);

    const isEnabled = notifications[enabledKey] as boolean;
    const hour = notifications[hourKey] as number;
    const minute = notifications[minuteKey] as number;

    const handleToggle = useCallback(async (value: boolean) => {
      updateSetting(enabledKey, value);
      if (value) {
        const granted = await requestNotificationPermission();
        if (!granted) {
          Alert.alert('تنبيه', 'يرجى تفعيل صلاحية الإشعارات من إعدادات الجهاز');
          updateSetting(enabledKey, false);
          return;
        }
      }
      setTimeout(() => { reschedule(); }, 100);
    }, [enabledKey, updateSetting, reschedule]);

    const handleTimeChange = useCallback((h: number, m: number) => {
      updateSetting(hourKey, h);
      updateSetting(minuteKey, m);
      setTimeout(() => { reschedule(); }, 100);
    }, [hourKey, minuteKey, updateSetting, reschedule]);

    return (
      <View style={[styles.notificationRow, glassStyles.glassPanel]}>
        <View style={styles.rowTitleContainer}>
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={22} color={colors.primary} />
          <Text style={styles.rowTitle}>{title}</Text>
        </View>
        <View style={styles.rowControls}>
          <TimePickerInput hour={hour} minute={minute} onChangeTime={handleTimeChange} enabled={isEnabled} />
          <Switch
            value={isEnabled}
            onValueChange={handleToggle}
            trackColor={{ false: 'rgba(255,255,255,0.1)', true: colors.primary }}
            thumbColor={colors.textPrimary}
            style={styles.switchControl}
          />
        </View>
      </View>
    );
  }
);
NotificationRow.displayName = 'NotificationRow';

// ─── زر الخط المتحرك ─────────────────────────────────────────
const FontPill = ({ size, currentSize, onPress }: { size: number, currentSize: number, onPress: () => void }) => {
  const isActive = currentSize === size;
  const progress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(isActive ? 1 : 0, { duration: 250 });
  }, [isActive, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      [colors.surface, colors.primary]
    );
    const borderColor = interpolateColor(
      progress.value,
      [0, 1],
      [colors.surfaceBorder, colors.primary]
    );
    return {
      backgroundColor,
      borderColor,
    };
  });

  const textAnimatedStyle = useAnimatedStyle(() => {
    const color = interpolateColor(
      progress.value,
      [0, 1],
      [colors.textSecondary, colors.background]
    );
    return { color };
  });

  return (
    <Pressable style={styles.fontPillWrapper} onPress={onPress}>
      <Animated.View style={[styles.fontPill, animatedStyle, isActive && glows.primary, isActive && styles.androidGlowFix]}>
        <Animated.Text style={[styles.fontPillText, textAnimatedStyle]}>
          {size}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
};

const AlignmentPill = ({
  title,
  isActive,
  onPress,
}: {
  title: string;
  isActive: boolean;
  onPress: () => void;
}) => {
  const progress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(isActive ? 1 : 0, { duration: 250 });
  }, [isActive, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0, 1],
      [colors.surface, colors.primary]
    );
    const borderColor = interpolateColor(
      progress.value,
      [0, 1],
      ['rgba(255,255,255,0.1)', colors.primary]
    );
    return {
      backgroundColor,
      borderColor,
    };
  });

  const textAnimatedStyle = useAnimatedStyle(() => {
    const color = interpolateColor(
      progress.value,
      [0, 1],
      [colors.textSecondary, colors.background]
    );
    return { color };
  });

  return (
    <Pressable style={styles.fontPillWrapper} onPress={onPress}>
      <Animated.View style={[styles.fontPill, animatedStyle, isActive && glows.primary, isActive && styles.androidGlowFix]}>
        <Animated.Text style={[styles.fontPillText, textAnimatedStyle, { fontSize: typography.sizes.sm }]}>
          {title}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
};

// ─── الشاشة الرئيسية ─────────────────────────────────────────
const SettingsScreen = () => {
  const athkarFontSize   = useSettingsStore((s) => s.athkarFontSize);
  const setFontSize      = useSettingsStore((s) => s.setAthkarFontSize);
  const textAlignment    = useSettingsStore((s) => s.textAlignment);
  const setTextAlignment = useSettingsStore((s) => s.setTextAlignment);
  const fontSizes: Array<number> = [16, 20, 24, 28, 32, 36, 40];

  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const resetSkip = useAuthStore((s) => s.resetSkip);
  const authLoading = useAuthStore((s) => s.loading);

  const handleLogout = useCallback(async () => {
    if (Platform.OS === 'web') {
      if (window.confirm('هل أنت متأكد من تسجيل الخروج؟')) {
        await signOut();
      }
    } else {
      Alert.alert(
        'تسجيل الخروج',
        'هل أنت متأكد من تسجيل الخروج؟ سيتم حفظ بياناتك سحابياً.',
        [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'تسجيل خروج', style: 'destructive', onPress: async () => { await signOut(); } },
        ]
      );
    }
  }, [signOut]);

  // ─── الأذكار المحذوفة ────────────────────────────────────────
  const deletedAthkar     = useCustomZekrStore((s) => s.deletedAthkar);
  const restoreAllDeleted = useCustomZekrStore((s) => s.restoreAllDeleted);
  const deletedCount      = Object.keys(deletedAthkar).length;

  const handleRestoreAll = useCallback(() => {
    if (Platform.OS === 'web') {
      if (window.confirm(`سيتم استعادة ${deletedCount} ذكر محذوف. هل أنت متأكد؟`)) {
        restoreAllDeleted();
      }
    } else {
      Alert.alert(
        'استعادة الأذكار',
        `سيتم استعادة ${deletedCount} ذكر محذوف`,
        [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'استعادة', onPress: restoreAllDeleted },
        ]
      );
    }
  }, [deletedCount, restoreAllDeleted]);

  const handleGlobalReset = useCallback(() => {
    const performReset = async () => {
      await useSettingsStore.getState().clearStore();
      useCustomZekrStore.getState().clearStore();
      usePreferenceStore.getState().clearStore();
      useTasbeehStore.getState().clearStore();
      useStreakStore.getState().clearStore();
    };

    if (Platform.OS === 'web') {
      if (window.confirm('هل أنت متأكد من تهيئة التطبيق بالكامل؟ لا يمكن التراجع عن هذا الإجراء وسيتم حذف جميع البيانات والإحصائيات والتقدم والخط والمفضلة والإعدادات.')) {
        performReset();
      }
    } else {
      Alert.alert(
        'إعادة ضبط التطبيق بالكامل',
        'هل أنت متأكد من تهيئة التطبيق بالكامل؟ لا يمكن التراجع عن هذا الإجراء وسيتم حذف جميع البيانات والإحصائيات والتقدم والخط والمفضلة والإعدادات.',
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'إعادة ضبط كل شيء',
            style: 'destructive',
            onPress: performReset,
          },
        ]
      );
    }
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* قسم الحساب والأمان */}
        <Text style={styles.sectionTitle}>الحساب والأمان</Text>
        {user ? (
          <View style={[glassStyles.glassPanel, styles.accountCard]}>
            <View style={styles.accountHeader}>
              <View style={styles.avatarCircle}>
                <Ionicons name="person" size={24} color={colors.primary} />
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.usernameText}>
                  {user.user_metadata?.username || 'مستخدم الأذكار'}
                </Text>
                <Text style={styles.emailText}>{user.email}</Text>
              </View>
            </View>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, { borderColor: 'rgba(16, 217, 160, 0.2)' }]}>
                <Ionicons name="cloud-done-outline" size={14} color={colors.primary} style={{ marginLeft: 4 }} />
                <Text style={[styles.badgeText, { color: colors.primary }]}>المزامنة السحابية نشطة</Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.logoutButton,
                pressed && { opacity: 0.8 },
                authLoading && { opacity: 0.6 }
              ]}
              onPress={handleLogout}
              disabled={authLoading}
            >
              {authLoading ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <>
                  <Ionicons name="log-out-outline" size={18} color="#EF4444" style={{ marginLeft: 6 }} />
                  <Text style={styles.logoutButtonText}>تسجيل الخروج</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={[glassStyles.glassPanel, styles.guestCard]}>
            <View style={styles.accountHeader}>
              <View style={[styles.avatarCircle, { backgroundColor: 'rgba(244, 185, 66, 0.12)' }]}>
                <Ionicons name="cloud-offline-outline" size={24} color={colors.secondary} />
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.usernameText}>حساب زائر (غير مسجل)</Text>
                <Text style={styles.guestWarningText}>
                  بياناتك تُحفظ محلياً فقط وعرضة للضياع في حال حذف التطبيق.
                </Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.loginLinkButton,
                pressed && { opacity: 0.85 },
                glows.primary,
                styles.androidGlowFix
              ]}
              onPress={resetSkip}
            >
              <Ionicons name="person-add-outline" size={18} color={colors.background} style={{ marginLeft: 6 }} />
              <Text style={styles.loginLinkButtonText}>إنشاء حساب أو تسجيل دخول</Text>
            </Pressable>
          </View>
        )}

        {/* قسم الإشعارات */}
        <Text style={styles.sectionTitle}>الإشعارات</Text>
        <NotificationRow title="أذكار الصباح" icon="sunny-outline" enabledKey="morningEnabled" hourKey="morningHour" minuteKey="morningMinute" />
        <NotificationRow title="أذكار المساء" icon="partly-sunny-outline" enabledKey="eveningEnabled" hourKey="eveningHour" minuteKey="eveningMinute" />
        <NotificationRow title="أذكار النوم" icon="moon-outline" enabledKey="sleepEnabled" hourKey="sleepHour" minuteKey="sleepMinute" />
        <NotificationRow title="يوم الجمعة" icon="calendar-outline" enabledKey="fridayEnabled" hourKey="fridayHour" minuteKey="fridayMinute" />

        {/* قسم محاذاة النص */}
        <Text style={styles.sectionTitle}>محاذاة النص</Text>
        <View style={styles.alignmentRow}>
          <AlignmentPill
            title="مضبوط (Justified)"
            isActive={textAlignment === 'justify'}
            onPress={() => setTextAlignment('justify')}
          />
          <AlignmentPill
            title="طبيعي (Right)"
            isActive={textAlignment === 'right'}
            onPress={() => setTextAlignment('right')}
          />
        </View>

        {/* قسم حجم الخط */}
        <Text style={styles.sectionTitle}>حجم خط الأذكار</Text>
        <View style={styles.fontSizeRow}>
          {fontSizes.map((size) => (
            <FontPill key={size} size={size} currentSize={athkarFontSize} onPress={() => setFontSize(size)} />
          ))}
        </View>

        <View style={[glassStyles.glassPanel, styles.sliderContainer]}>
          <Text style={styles.sliderLabel}>تعديل دقيق ({athkarFontSize})</Text>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={16}
            maximumValue={60}
            step={1}
            value={athkarFontSize}
            onValueChange={setFontSize}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.surfaceBorder}
            thumbTintColor={colors.textPrimary}
          />
        </View>

        {/* معاينة الخط */}
        <View style={[glassStyles.glassPanel, styles.previewCard]}>
          <Text style={[styles.previewText, { fontSize: athkarFontSize, lineHeight: athkarFontSize * 1.65, textAlign: textAlignment }]}>
            بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
            (هذا نص تجريبي لمعاينة الحجم والمحاذاة، سيتم تطبيقه على جميع الأذكار في التطبيق)
          </Text>
        </View>

        {/* ─── قسم استعادة الأذكار المحذوفة — يظهر فقط إذا فيه محذوفات ─── */}
        {deletedCount > 0 && (
          <View style={[glassStyles.glassPanel, styles.restoreSection]}>
            <View style={styles.restoreHeader}>
              <Ionicons name="trash-outline" size={18} color="#F87171" style={{ marginLeft: spacing.sm }} />
              <Text style={styles.restoreSectionTitle}>إدارة الأذكار المحذوفة</Text>
            </View>
            <Text style={styles.restoreCountText}>
              {deletedCount === 1 ? 'يوجد ذكر محذوف واحد' : `يوجد ${deletedCount} أذكار محذوفة`}
            </Text>
            <Pressable
              style={({ pressed }) => [styles.restoreButton, pressed && { opacity: 0.85 }]}
              onPress={handleRestoreAll}
              accessible={true}
              accessibilityLabel="استعادة جميع الأذكار المحذوفة"
              accessibilityRole="button"
            >
              <Ionicons name="refresh-outline" size={18} color={colors.background} style={{ marginLeft: spacing.sm }} />
              <Text style={styles.restoreButtonText}>استعادة جميع الأذكار</Text>
            </Pressable>
          </View>
        )}

        {/* قسم إعادة ضبط التطبيق بالكامل */}
        <Text style={styles.sectionTitle}>إعادة ضبط التطبيق</Text>
        <View style={[glassStyles.glassPanel, styles.resetSection]}>
          <View style={styles.restoreHeader}>
            <Ionicons name="warning-outline" size={18} color="#EF4444" style={{ marginLeft: spacing.sm }} />
            <Text style={styles.resetSectionTitle}>تهيئة التطبيق بالكامل</Text>
          </View>
          <Text style={styles.restoreCountText}>
            سيتم تصفير كل شيء للتطبيق كأنه تم تثبيته لأول مرة (حذف التقدم اليومي، السلاسل، التحليلات، الإعدادات، المفضلة، والتعديلات بالكامل).
          </Text>
          <Pressable
            style={({ pressed }) => [styles.resetButton, pressed && { opacity: 0.85 }]}
            onPress={handleGlobalReset}
            accessible={true}
            accessibilityLabel="تهيئة التطبيق بالكامل"
            accessibilityRole="button"
          >
            <Ionicons name="trash-bin-outline" size={18} color="#FFF" style={{ marginLeft: spacing.sm }} />
            <Text style={styles.resetButtonText}>إعادة تعيين كافة البيانات</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xl },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm,
    color: colors.textSecondary, textAlign: 'right', marginBottom: spacing.sm, marginTop: spacing.lg,
  },
  notificationRow: {
    flexDirection: 'row-reverse', 
    justifyContent: 'space-between', 
    alignItems: 'center',
    padding: spacing.md, 
    marginBottom: spacing.sm,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  rowTitleContainer: { 
    flexDirection: 'row-reverse', 
    alignItems: 'center', 
    flexShrink: 1 
  },
  rowTitle: {
    fontFamily: typography.fonts.ui, 
    fontSize: typography.sizes.base,
    color: colors.textPrimary, 
    textAlign: 'right', 
    marginRight: spacing.sm,
    flexShrink: 1,
  },
  rowControls: { 
    flexDirection: 'row-reverse', 
    alignItems: 'center',
    gap: spacing.sm
  },
  switchControl: { marginLeft: spacing.sm },
  timePickerContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.xs,
  },
  timeInput: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    color: colors.textPrimary, backgroundColor: colors.surfaceHighlight,
    borderRadius: radius.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    textAlign: 'center', minWidth: 60,
    height: 36,
  },
  timeInputDisabled: { opacity: 0.4 },
  ampmButton: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    minWidth: 36,
    height: 36,
    backgroundColor: colors.surfaceHighlight,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  ampmButtonAm: {
    borderColor: 'rgba(16, 217, 160, 0.3)', // صبابة خفيفة باللون الأخضر الأساسي
  },
  ampmButtonPm: {
    borderColor: 'rgba(244, 185, 66, 0.3)', // صبابة خفيفة باللون الذهبي
  },
  ampmButtonDisabled: {
    opacity: 0.4,
  },
  ampmText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
  },
  fontSizeRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  alignmentRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  fontPillWrapper: {
    flex: 1,
    minWidth: 40,
  },
  fontPill: {
    height: 36, borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
    width: '100%',
  },
  fontPillText: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base,
  },
  androidGlowFix: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  previewCard: {
    padding: spacing.lg,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  previewText: {
    fontFamily: typography.fonts.ui,
    color: colors.textPrimary,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  restoreSection: {
    marginTop: spacing.xl,
    padding: spacing.md,
    borderColor: 'rgba(248, 113, 113, 0.2)', // أحمر خفيف
  },
  restoreHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  restoreSectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: '#F87171',
    textAlign: 'right',
  },
  restoreCountText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'right',
    marginBottom: spacing.md,
  },
  restoreButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  restoreButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.background,
    textAlign: 'right',
  },
  sliderContainer: {
    padding: spacing.md,
    marginBottom: spacing.md,
    alignItems: 'center',
  },
  sliderLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  resetSection: {
    marginTop: spacing.xl,
    padding: spacing.md,
    borderColor: 'rgba(239, 68, 68, 0.2)', // أحمر خفيف
  },
  resetSectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: '#EF4444',
    textAlign: 'right',
  },
  resetButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EF4444',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  resetButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: '#FFF',
    textAlign: 'right',
  },
  accountCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  guestCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderColor: 'rgba(244, 185, 66, 0.2)',
  },
  accountHeader: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(16, 217, 160, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountInfo: {
    flex: 1,
    alignItems: 'flex-start',
  },
  usernameText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'right',
    width: '100%',
  },
  emailText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'right',
    width: '100%',
    marginTop: 2,
  },
  guestWarningText: {
    fontFamily: typography.fonts.ui,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    width: '100%',
    marginTop: 4,
    lineHeight: 16,
  },
  badgeRow: {
    flexDirection: 'row-reverse',
    marginTop: spacing.sm,
  },
  badge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.full,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  badgeText: {
    fontFamily: typography.fonts.ui,
    fontSize: 10,
  },
  logoutButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
  },
  logoutButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: '#EF4444',
  },
  loginLinkButton: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  loginLinkButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.background,
  },
});
