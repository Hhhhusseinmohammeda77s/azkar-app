// app/settings.tsx
import React, { useCallback, useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Switch, Pressable, TextInput, Alert, Platform, ActivityIndicator, Share,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, interpolateColor } from 'react-native-reanimated';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useStreakStore } from '@/store/useStreakStore';
import { requestNotificationPermission, clearNotificationIgnoreState, getHabitSuggestion } from '@/hooks/useNotifications';
import type { NotificationSettings } from '@/types/athkar';
import { useAuthStore } from '@/store/useAuthStore';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import { useReaderStore } from '@/store/useReaderStore';
import { useUpdates } from '@/hooks/useUpdates';
import UpdateCheckRow from '@/components/ui/UpdateCheckRow';
import { useToast } from '@/components/ui/Toast';
import { createMMKV } from 'react-native-mmkv';
import { getOwnedStorageKey } from '@/utils/localOwnerStorage';
import { SEARCH_HISTORY_KEY } from '@/utils/searchHistoryStorage';
import { pluralize } from '@/utils/pluralize';
import { toArabicDigits } from '@/utils/arabicNumbers';
import { DEFAULT_MOMENT_WINDOWS, getMomentLabel, getMomentWindows, setMomentWindows, setNightModeOverride, useMomentSettings, type Moment } from '@/utils/moments';
import { createBackup, restoreParsedBackup, RestoreFailedError } from '@/utils/restoreBackup';
import { InvalidBackupError, parseBackup, type ParsedBackup } from '@/utils/backup';

type Windows = ReturnType<typeof getMomentWindows>;
type TimeMethod = 'clock' | 'habit' | 'prayer';
const moments = ['morning', 'day', 'evening', 'night'] as const;
const fallbackLabels = { morning: 'الصباح', day: 'النهار', evening: 'المساء', night: 'الليل' };

// Stream F has only a declaration stub. Stream B supplies the runtime at merge.
// These windows are fallback-only defaults; the engine owns the real values.
function readWindows(): Windows {
  try {
    return getMomentWindows();
  } catch {
    return { morning: ['05:00', '11:00'], day: ['11:00', '15:00'], evening: ['15:00', '19:00'], night: ['19:00', '05:00'] };
  }
}

function momentLabel(moment: Moment) {
  try { return getMomentLabel(moment); } catch { return fallbackLabels[moment]; }
}

function hhmm(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// ─── مكون اختيار الوقت ──────────────────────────
interface TimePickerInputProps {
  hour: number;
  minute: number;
  onChangeTime: (hour: number, minute: number) => void;
  enabled: boolean;
}

const TimePickerInput: React.FC<TimePickerInputProps> = React.memo(
  ({ hour, minute, onChangeTime, enabled }) => {
    const { colors, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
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
          accessibilityLabel="الوقت بنظام 12 ساعة"
          accessibilityHint="أدخل الوقت بصيغة ساعتين ثم دقيقتين، مثل ٠٥:٣٠"
        />
        <Pressable
          style={[
            styles.ampmButton,
            !enabled && styles.ampmButtonDisabled,
            isPm ? styles.ampmButtonPm : styles.ampmButtonAm,
          ]}
          onPress={toggleAmPm}
          disabled={!enabled}
          accessibilityRole="button"
          accessibilityLabel={isPm ? 'تغيير الوقت من مساءً إلى صباحًا' : 'تغيير الوقت من صباحًا إلى مساءً'}
          accessibilityState={{ disabled: !enabled }}
        >
          <Text style={styles.ampmText}>{isPm ? 'م' : 'ص'}</Text>
        </Pressable>
      </View>
    );
  }
);
TimePickerInput.displayName = 'TimePickerInput';

const ChoicePill = ({ label, selected = false, disabled = false, onPress }: {
  label: string; selected?: boolean; disabled?: boolean; onPress?: () => void;
}) => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} style={[styles.choicePill, selected && styles.selectedPill, disabled && styles.disabledPill]}>
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
};

const MomentWindowEditor = () => {
  const { glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [windows, setWindows] = useState<Windows>(readWindows);
  const [retryKey, setRetryKey] = useState(0);
  const { showToast } = useToast();
  const storedWindows = useMomentSettings().windows;
  useEffect(() => { setWindows(storedWindows); }, [storedWindows]);

  function changeBound(moment: Moment, bound: 0 | 1, hour: number, minute: number) {
    const previous = windows;
    const pair: [string, string] = [...previous[moment]];
    pair[bound] = hhmm(hour, minute);
    try {
      setMomentWindows({ [moment]: pair });
      setWindows({ ...previous, [moment]: pair });
    } catch (error) {
      setWindows(previous);
      // Reset the picker draft even when its numeric props have not changed.
      setRetryKey(key => key + 1);
      // K4: the revert used to be silent — tell the user why the time was refused.
      showToast({
        message: error instanceof Error ? error.message : 'تعذر حفظ هذا الوقت.',
        variant: 'error',
      });
    }
  }

  return (
    <View style={[glassStyles.glassPanel, styles.windowEditor]}>
      {moments.map(moment => (
        <View key={moment} style={styles.windowRow}>
          <Text style={styles.windowLabel}>{momentLabel(moment)}</Text>
          {([0, 1] as const).map(bound => {
            const [hour, minute] = windows[moment][bound].split(':').map(Number);
            return (
              <View key={`${bound}-${retryKey}`} style={styles.windowBound}>
                <Text style={styles.hint}>{bound === 0 ? 'من' : 'إلى'}</Text>
                <TimePickerInput hour={hour} minute={minute} enabled
                  onChangeTime={(h, m) => changeBound(moment, bound, h, m)} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
};

// ─── مكون صف الإشعار ─────────────────────────────────────────
interface NotificationRowProps {
  title: string;
  icon: string;
  enabledKey: keyof NotificationSettings;
  hourKey: keyof NotificationSettings;
  minuteKey: keyof NotificationSettings;
  ward?: 'morning' | 'evening' | 'sleep';
  timeMethod?: TimeMethod;
}

const NotificationRow: React.FC<NotificationRowProps> = React.memo(
  ({ title, icon, enabledKey, hourKey, minuteKey, ward, timeMethod = 'clock' }) => {
    const { colors, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const notifications = useSettingsStore((s) => s.notifications);
    const updateSetting = useSettingsStore((s) => s.updateNotificationSetting);
    const reschedule = useSettingsStore((s) => s.rescheduleAllNotifications);
    const type = useSettingsStore(s => (ward && s.reminderTypes[ward]) ?? 'alarm');
    const setReminderType = useSettingsStore(s => s.setReminderType);
    const suggestion = timeMethod === 'habit' && ward ? getHabitSuggestion(ward) : null;

    const isEnabled = notifications[enabledKey] as boolean;
    const hour = notifications[hourKey] as number;
    const minute = notifications[minuteKey] as number;

    const handleToggle = useCallback(async (value: boolean) => {
      updateSetting(enabledKey, value);
      if (value) {
        const granted = await requestNotificationPermission();
        if (!granted) {
          updateSetting(enabledKey, false);
          Alert.alert('تنبيه', 'يرجى تفعيل صلاحية الإشعارات من إعدادات الجهاز');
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
          <Ionicons accessible={false} name={icon as keyof typeof Ionicons.glyphMap} size={22} color={colors.primary} />
          <Text style={styles.rowTitle}>{title}</Text>
        </View>
        <View style={styles.rowControls}>
          <TimePickerInput hour={hour} minute={minute} onChangeTime={handleTimeChange} enabled={isEnabled} />
          <Switch value={isEnabled} onValueChange={handleToggle}
            trackColor={{ false: colors.track, true: colors.primary }} thumbColor={colors.textPrimary} style={styles.switchControl} />
        </View>
        {timeMethod === 'habit' && ward && (
          <View style={styles.habitRow}>
            {suggestion ? (
              <ChoicePill label={`استخدام وقت عادتي (${toArabicDigits(hhmm(suggestion.hour, suggestion.minute))})`}
                onPress={() => handleTimeChange(suggestion.hour, suggestion.minute)} />
            ) : <Text style={styles.hint}>لا يوجد سجل استخدام بعد لهذا الورد</Text>}
          </View>
        )}
        {isEnabled && ward && (
          <View style={styles.typeRow}>
            <ChoicePill label="هادئ" selected={type === 'quiet'} onPress={() => setReminderType(ward, 'quiet')} />
            <ChoicePill label="منبّه" selected={type === 'alarm'} onPress={() => setReminderType(ward, 'alarm')} />
          </View>
        )}
      </View>
    );
  }
);
NotificationRow.displayName = 'NotificationRow';

// ─── زر الخط المتحرك ─────────────────────────────────────────
const FontPill = ({ size, currentSize, onPress }: { size: number, currentSize: number, onPress: () => void }) => {
  const { colors, glows, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const isActive = currentSize === size;
  const progress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    progress.value = reduceMotion ? (isActive ? 1 : 0) : withTiming(isActive ? 1 : 0, { duration: 250 });
  }, [isActive, progress, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(progress.value, [0, 1], [colors.surface, colors.primary]);
    const borderColor = interpolateColor(progress.value, [0, 1], [colors.textSecondary, colors.primary]);
    return { backgroundColor, borderColor };
  });

  const textAnimatedStyle = useAnimatedStyle(() => {
    const color = interpolateColor(progress.value, [0, 1], [colors.textSecondary, colors.background]);
    return { color };
  });

  return (
    <Pressable style={styles.fontPillWrapper} onPress={onPress} accessibilityRole="button" accessibilityLabel={`حجم خط الأذكار ${toArabicDigits(size)}`} accessibilityState={{ selected: isActive }}>
      <Animated.View style={[styles.fontPill, animatedStyle, isActive && glows.primary, isActive && styles.androidGlowFix]}>
        <Animated.Text style={[styles.fontPillText, textAnimatedStyle]}>{toArabicDigits(size)}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
};

const AlignmentPill = ({ title, isActive, onPress }: { title: string; isActive: boolean; onPress: () => void }) => {
  const { colors, glows, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const progress = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    progress.value = reduceMotion ? (isActive ? 1 : 0) : withTiming(isActive ? 1 : 0, { duration: 250 });
  }, [isActive, progress, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(progress.value, [0, 1], [colors.surface, colors.primary]);
    const borderColor = interpolateColor(progress.value, [0, 1], [colors.track, colors.primary]);
    return { backgroundColor, borderColor };
  });

  const textAnimatedStyle = useAnimatedStyle(() => {
    const color = interpolateColor(progress.value, [0, 1], [colors.textSecondary, colors.background]);
    return { color };
  });

  return (
    <Pressable style={styles.alignmentPillWrapper} onPress={onPress} accessibilityRole="button" accessibilityLabel={`المظهر ${title}`} accessibilityState={{ selected: isActive }}>
      <Animated.View style={[styles.fontPill, animatedStyle, isActive && glows.primary, isActive && styles.androidGlowFix]}>
        <Animated.Text style={[styles.fontPillText, textAnimatedStyle, styles.alignmentText]}>{title}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
};


const BackupCard = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [paste, setPaste] = useState('');
  const [status, setStatus] = useState<'success' | 'invalid' | 'shareError' | 'restoreError' | 'rollbackError' | 'reminderError' | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const exportBackup = async () => {
    if (busy) return;
    setStatus(null);
    setBusy('export');
    try {
      const data = createBackup();
      const text = JSON.stringify(data, null, 2);
      if (Platform.OS !== 'web' && await Sharing.isAvailableAsync()) {
        const day = new Date().toISOString().slice(0, 10);
        const file = new File(Paths.cache, `azkar-backup-${day}.json`);
        if (file.exists) file.delete();
        file.create();
        file.write(text);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'نسخة احتياطية من أذكارك' });
      } else {
        await Share.share({ message: text, title: 'نسخة احتياطية من أذكارك' });
      }
    } catch {
      setStatus('shareError');
    } finally {
      setBusy(null);
    }
  };

  const performImport = async (data: ParsedBackup) => {
    if (busy) return;
    setStatus(null);
    setBusy('import');
    try {
      const remindersUpdated = await restoreParsedBackup(data);
      setPaste('');
      setStatus(remindersUpdated ? 'success' : 'reminderError');
    } catch (error) {
      // Keep the pasted backup on every failure so it can be retried or saved.
      setStatus(error instanceof RestoreFailedError && error.rollbackFailed ? 'rollbackError' : 'restoreError');
    } finally {
      setBusy(null);
    }
  };

  const importBackup = () => {
    if (busy) return;
    let data: ParsedBackup;
    try {
      // Parse and validate once; the parsed object is what gets restored.
      data = parseBackup(paste);
    } catch (error) {
      setStatus(error instanceof SyntaxError || error instanceof InvalidBackupError ? 'invalid' : 'restoreError');
      return;
    }
    if (data.version === 1) {
      void performImport(data);
      return;
    }
    const message = 'سيستبدل هذا الاستيراد بياناتك الحالية المشمولة بالنسخة. صدّر نسخة احتياطية أولاً إذا أردت الاحتفاظ بها. هل تريد المتابعة؟';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) void performImport(data);
    } else {
      Alert.alert('استبدال البيانات المشمولة', message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'استيراد واستبدال', style: 'destructive', onPress: () => { void performImport(data); } },
      ]);
    }
  };

  return (
    <View style={[glassStyles.glassPanel, styles.backupCard]}>
      <Text style={styles.windowLabel}>نسخة احتياطية</Text>
      <Text style={styles.backupScope}>
        تشمل النسخة: أذكارك المضافة والمعدلة والمحذوفة، المفضلة والترتيب المخصص، حجم الخط العام والمخصص لكل ذكر، المظهر، إظهار اختصار أذكار بعد السلام، نوافذ اللحظات والوضع الليلي، أوقات التذكيرات وتفعيلها ونوعها وحالة إيقافها المؤقت، تقدم اليوم، السلاسل وسجل الإكمال والإحصائيات، وسجل البحث، والمجموعات والفئات المخصصة.
      </Text>
      <Text style={styles.backupScope}>
        لا تشمل الحساب أو كلمة المرور أو رموز الدخول أو صلاحية الإشعارات. الاستيراد من الإصدار ٢ يستبدل البيانات المشمولة؛ الإصدار ١ يدمج أذكارك المضافة والمعدلة والمفضلة مع الحالية ولا يمس الإعدادات أو التقدم. استيراد نسخة قديمة لا تحتوي على حقل المجموعات المخصصة سيؤدي لمسح المجموعات والفئات المخصصة الحالية. تُصدَّر النسخة ملفاً باسم ⁦azkar-backup-YYYY-MM-DD.json⁩ تشاركه أو تحفظه حيث تشاء، وللاستيراد الصق محتوى الملف في الخانة أسفل.
      </Text>
      <ChoicePill label={busy === 'export' ? 'جارٍ تجهيز النسخة…' : 'تصدير نسخة احتياطية'} disabled={busy !== null} onPress={exportBackup} />
      <TextInput multiline style={styles.importInput} accessibilityLabel="نص النسخة الاحتياطية للاستيراد" value={paste} editable={busy === null} onChangeText={text => { setPaste(text); setStatus(null); }}
        placeholder="الصق نص النسخة الاحتياطية هنا…" placeholderTextColor={colors.textSecondary} autoCapitalize="none" autoCorrect={false} />
      <ChoicePill label={busy === 'import' ? 'جارٍ الاستيراد…' : 'استيراد'} disabled={busy !== null || paste.trim().length === 0} onPress={importBackup} />
      {status && <Text accessibilityLiveRegion="polite" style={[styles.statusText, status !== 'success' && styles.errorText]}>
        {status === 'success' ? 'تم الاستيراد بنجاح' : status === 'invalid' ? 'ملف غير صالح — تأكد من نص النسخة الاحتياطية' : status === 'shareError' ? 'تعذّرت مشاركة النسخة الاحتياطية' : status === 'reminderError' ? 'تم استيراد البيانات، لكن تعذّر تحديث التذكيرات. راجع أوقاتها وصلاحية الإشعارات.' : status === 'rollbackError' ? 'تعذّر إكمال الاستيراد، وقد تكون بعض البيانات استُبدلت بالفعل. احتفظ بنسختك الاحتياطية، وصدّر نسخة من الحالة الحالية قبل أي محاولة أخرى.' : 'تعذّر استيراد البيانات ولم يتغير شيء. احتفظ بنسختك وحاول مرة أخرى.'}
      </Text>}
    </View>
  );
};

// ─── الشاشة الرئيسية ─────────────────────────────────────────
const SettingsScreen = () => {
  const { colors, glassStyles, glows, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const showAfterPrayerShortcut = useSettingsStore((s) => s.showAfterPrayerShortcut);
  const setShowAfterPrayerShortcut = useSettingsStore((s) => s.setShowAfterPrayerShortcut);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const athkarFontSize = useSettingsStore((s) => s.athkarFontSize);
  const setFontSize = useSettingsStore((s) => s.setAthkarFontSize);
  const fontSizes: Array<number> = [16, 20, 24, 28, 32, 36, 40];
  const anyEnabled = useSettingsStore(({ notifications: n }) => n.morningEnabled || n.eveningEnabled || n.sleepEnabled || n.fridayEnabled);
  const [timeMethod, setTimeMethod] = useState<TimeMethod>('clock');

  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const resetSkip = useAuthStore((s) => s.resetSkip);
  const retrySync = useAuthStore((s) => s.retrySync);
  const authLoading = useAuthStore((s) => s.loading);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const syncError = useAuthStore((s) => s.syncError);

  const { status: updateStatus, errorMessage: updateErrorMessage, checkForUpdates, applyUpdate } = useUpdates();
  const [permissionWarning, setPermissionWarning] = useState(false);
  useEffect(() => {
    let mounted = true;
    const reconcile = async () => {
      const granted = await useSettingsStore.getState().reconcileNotificationPermission();
      if (!mounted) return;
      setPermissionWarning(!granted);
    };
    void reconcile();
    return () => { mounted = false; };
  }, []);

  const handleLogout = useCallback(async () => {
    const message = 'هل أنت متأكد من تسجيل الخروج؟ سيتم محاولة رفع بياناتك قبل الخروج، وإن تعذّر الاتصال تبقى محفوظة على هذا الجهاز.';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) await signOut();
    } else {
      Alert.alert('تسجيل الخروج', message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'تسجيل خروج', style: 'destructive', onPress: async () => { await signOut(); } },
      ]);
    }
  }, [signOut]);

  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);
  const restoreAllDeleted = useCustomZekrStore((s) => s.restoreAllDeleted);
  const deletedCount = Object.keys(deletedAthkar).length;
  const deletedLabel = pluralize(deletedCount, { one: 'ذكر محذوف', two: 'ذكران محذوفان', few: 'أذكار محذوفة', many: 'ذكرًا محذوفًا' });

  const handleRestoreAll = useCallback(() => {
    if (Platform.OS === 'web') {
      if (window.confirm(`سيتم استعادة ${deletedLabel}. هل أنت متأكد؟`)) restoreAllDeleted();
    } else {
      Alert.alert('استعادة الأذكار', `سيتم استعادة ${deletedLabel}`, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'استعادة', onPress: restoreAllDeleted },
      ]);
    }
  }, [deletedLabel, restoreAllDeleted]);

  const handleGlobalReset = useCallback(() => {
    const performReset = async () => {
      await useSettingsStore.getState().clearStore();
      useCustomZekrStore.getState().clearStore();
      usePreferenceStore.getState().clearStore();
      useTasbeehStore.getState().clearStore();
      useStreakStore.getState().clearStore();
      useCustomGroupsStore.getState().clearStore();
      useReaderStore.getState().clearStore(); // وضع العرض ومرساة القراءة وإيصال التراجع
      // BH2-08: residues the store clearStore() calls leave behind — a ward
      // paused by the ignore gradient would keep suppressing the fresh
      // default reminders, and the old search history / banner dismissal /
      // custom moment windows would survive a "reset everything".
      clearNotificationIgnoreState();
      setMomentWindows(DEFAULT_MOMENT_WINDOWS);
      setNightModeOverride(null);
      const searchHistoryStorage = createMMKV({ id: 'search-history-storage' });
      searchHistoryStorage.remove(getOwnedStorageKey(SEARCH_HISTORY_KEY));
      searchHistoryStorage.remove(SEARCH_HISTORY_KEY);
      createMMKV({ id: 'banner-storage' }).remove('bannerDismissed');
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
          { text: 'إعادة ضبط كل شيء', style: 'destructive', onPress: performReset },
        ]
      );
    }
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionTitle}>الحساب والمزامنة</Text>
        {user ? (
          <View style={[glassStyles.glassPanel, styles.accountCard]}>
            <View style={styles.accountHeader}>
              <View style={styles.avatarCircle}>
                <Ionicons accessible={false} name="person" size={24} color={colors.primary} />
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.usernameText}>{user.user_metadata?.username || 'مستخدم الأذكار'}</Text>
                <Text style={styles.emailText}>{user.email}</Text>
              </View>
            </View>
            <View style={styles.badgeRow}>
              <View style={[styles.badge, styles.badgeBorder]}>
                <Ionicons accessible={false}
                  name={syncStatus === 'synced' ? 'cloud-done-outline' : syncStatus === 'syncing' ? 'sync-outline' : 'cloud-offline-outline'}
                  size={14} color={syncStatus === 'offline' ? colors.secondary : colors.primary} style={styles.badgeIcon} />
                <Text style={[styles.badgeText, syncStatus === 'offline' && styles.offlineText]}>
                  {syncStatus === 'synced' ? 'تمت المزامنة السحابية' : syncStatus === 'syncing' ? 'جارٍ رفع البيانات…' : 'المزامنة غير متاحة — محفوظ محلياً'}
                </Text>
              </View>
              {syncError && (
              <Pressable style={styles.syncRetryButton} onPress={retrySync} accessibilityRole="button" accessibilityLabel={`إعادة محاولة المزامنة: ${syncError}`}>
                  <Text style={styles.syncRetryText}>{syncError} اضغط لإعادة المحاولة.</Text>
                </Pressable>
              )}
            </View>
            <Pressable style={({ pressed }) => [styles.logoutButton, pressed && styles.logoutPressed, authLoading && styles.loading]}
              onPress={handleLogout} disabled={authLoading}>
              {authLoading ? <ActivityIndicator size="small" color={colors.danger} /> : (
                <>
                  <Ionicons accessible={false} name="log-out-outline" size={18} color={colors.danger} style={styles.accountButtonIcon} />
                  <Text style={styles.logoutButtonText}>تسجيل الخروج</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={[glassStyles.glassPanel, styles.guestCard]}>
            <View style={styles.accountHeader}>
              <View style={[styles.avatarCircle, styles.guestAvatar]}>
                <Ionicons accessible={false} name="cloud-offline-outline" size={24} color={colors.secondary} />
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.usernameText}>حساب زائر (غير مسجل)</Text>
                <Text style={styles.guestWarningText}>بياناتك تُحفظ محلياً فقط وعرضة للضياع في حال حذف التطبيق.</Text>
              </View>
            </View>
            <Pressable style={({ pressed }) => [styles.loginLinkButton, pressed && styles.pressed, glows.primary, styles.androidGlowFix]}
              onPress={resetSkip}>
              <Ionicons accessible={false} name="person-add-outline" size={18} color={colors.background} style={styles.accountButtonIcon} />
              <Text style={styles.loginLinkButtonText}>إنشاء حساب أو تسجيل دخول</Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.sectionTitle}>الأوقات والتذكيرات</Text>
        <MomentWindowEditor />
        <View style={styles.methodRow}>
          <ChoicePill label="الساعة" selected={timeMethod === 'clock'} onPress={() => setTimeMethod('clock')} />
          <ChoicePill label="من عادتي" selected={timeMethod === 'habit'} onPress={() => setTimeMethod('habit')} />
          <ChoicePill label="أوقات الصلاة — قريباً" disabled />
        </View>
        {permissionWarning && anyEnabled && (
          <Text style={styles.permissionWarning}>صلاحية الإشعارات غير مفعّلة من إعدادات الجهاز. فعّلها ثم أعد تشغيل التذكير.</Text>
        )}
        <NotificationRow ward="morning" timeMethod={timeMethod} title="أذكار الصباح" icon="sunny-outline" enabledKey="morningEnabled" hourKey="morningHour" minuteKey="morningMinute" />
        <NotificationRow ward="evening" timeMethod={timeMethod} title="أذكار المساء" icon="partly-sunny-outline" enabledKey="eveningEnabled" hourKey="eveningHour" minuteKey="eveningMinute" />
        <NotificationRow ward="sleep" timeMethod={timeMethod} title="أذكار النوم" icon="moon-outline" enabledKey="sleepEnabled" hourKey="sleepHour" minuteKey="sleepMinute" />
        <NotificationRow title="يوم الجمعة" icon="calendar-outline" enabledKey="fridayEnabled" hourKey="fridayHour" minuteKey="fridayMinute" />
        <Text style={styles.hint}>{`إذا تجاهلت تذكيراً ${pluralize(3, { one: 'مرة', two: 'مرتان', few: 'مرات', many: 'مرة' })} متتالية يتوقف أسبوعاً، ثم يعود بتذكير أسبوعي واحد.`}</Text>

        <Text style={styles.sectionTitle}>القراءة والمظهر</Text>
        <View style={[glassStyles.glassPanel, styles.shortcutSetting, fontScale > 1.3 && styles.shortcutSettingLargeText]}>
          <View style={styles.shortcutSettingTextGroup}>
            <Text style={styles.shortcutSettingTitle}>اختصار أذكار بعد السلام</Text>
            <Text style={styles.shortcutSettingDescription}>
              إظهار اختصار الفئة أسفل الورد الرئيسي في شاشة الآن.
            </Text>
          </View>
          <Switch
            value={showAfterPrayerShortcut}
            onValueChange={setShowAfterPrayerShortcut}
            trackColor={{ false: colors.track, true: colors.primary }}
            thumbColor={colors.textPrimary}
            style={styles.shortcutSwitch}
            accessibilityRole="switch"
            accessibilityLabel="إظهار اختصار أذكار بعد السلام"
            accessibilityHint="إظهار اختصار الفئة أسفل الورد الرئيسي في شاشة الآن"
            accessibilityState={{ checked: showAfterPrayerShortcut }}
          />
        </View>
        <Text style={styles.sliderLabel}>حجم خط الأذكار</Text>
        <View style={styles.fontSizeRow}>
          {fontSizes.map((size) => (
            <FontPill key={size} size={size} currentSize={athkarFontSize} onPress={() => setFontSize(size)} />
          ))}
        </View>
        <View style={[glassStyles.glassPanel, styles.sliderContainer]}>
          <Text style={styles.sliderLabel}>تعديل دقيق ({toArabicDigits(athkarFontSize)})</Text>
          <Slider style={styles.slider} minimumValue={16} maximumValue={60} step={1} value={athkarFontSize}
            onValueChange={setFontSize} minimumTrackTintColor={colors.primary} maximumTrackTintColor={colors.surfaceBorder}
            thumbTintColor={colors.textPrimary} />
        </View>
        <View style={[glassStyles.glassPanel, styles.previewCard]}>
          <Text style={[styles.previewText, { fontSize: athkarFontSize, lineHeight: athkarFontSize * 1.8 }]}>
            بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
            (هذا نص تجريبي لمعاينة الحجم والمحاذاة، سيتم تطبيقه على جميع الأذكار في التطبيق)
          </Text>
        </View>
        <Text style={styles.cardLabel}>المظهر</Text>
        <View style={styles.alignmentRow}>
          <AlignmentPill title="داكن" isActive={themeMode === 'dark'} onPress={() => setThemeMode('dark')} />
          <AlignmentPill title="فاتح" isActive={themeMode === 'light'} onPress={() => setThemeMode('light')} />
        </View>

        <Text style={styles.sectionTitle}>البيانات</Text>
        <BackupCard />
        {deletedCount > 0 && (
          <View style={[glassStyles.glassPanel, styles.restoreSection]}>
            <View style={styles.restoreHeader}>
              <Ionicons accessible={false} name="trash-outline" size={18} color={colors.dangerText} style={styles.actionIcon} />
              <Text style={styles.restoreSectionTitle}>إدارة الأذكار المحذوفة</Text>
            </View>
            <Text style={styles.restoreCountText}>{`يوجد ${deletedLabel}`}</Text>
            <Pressable style={({ pressed }) => [styles.restoreButton, pressed && styles.pressed]} onPress={handleRestoreAll}
              accessible={true} accessibilityLabel="استعادة جميع الأذكار المحذوفة" accessibilityRole="button">
              <Ionicons accessible={false} name="refresh-outline" size={18} color={colors.background} style={styles.actionIcon} />
              <Text style={styles.restoreButtonText}>استعادة جميع الأذكار</Text>
            </Pressable>
          </View>
        )}
        <Text style={styles.cardLabel}>تحديثات التطبيق</Text>
        <UpdateCheckRow status={updateStatus} errorMessage={updateErrorMessage}
          onPress={updateStatus === 'available' ? applyUpdate : checkForUpdates} />
        <Text style={styles.cardLabel}>إعادة ضبط التطبيق</Text>
        <View style={[glassStyles.glassPanel, styles.resetSection]}>
          <View style={styles.restoreHeader}>
            <Ionicons accessible={false} name="warning-outline" size={18} color={colors.danger} style={styles.actionIcon} />
            <Text style={styles.resetSectionTitle}>تهيئة التطبيق بالكامل</Text>
          </View>
          <Text style={styles.restoreCountText}>
            سيتم تصفير كل شيء للتطبيق كأنه تم تثبيته لأول مرة (حذف التقدم اليومي، السلاسل، التحليلات، الإعدادات، المفضلة، والتعديلات بالكامل).
          </Text>
          <Pressable style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]} onPress={handleGlobalReset}
            accessible={true} accessibilityLabel="تهيئة التطبيق بالكامل" accessibilityRole="button">
            <Ionicons accessible={false} name="trash-bin-outline" size={18} color={colors.white} style={styles.actionIcon} />
            <Text style={styles.resetButtonText}>إعادة تعيين كافة البيانات</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SettingsScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xl },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm,
    color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl', marginBottom: spacing.sm, marginTop: spacing.lg,
  },
  cardLabel: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm,
    color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl', marginBottom: spacing.sm, marginTop: spacing.lg,
  },
  shortcutSetting: {
    minHeight: 72,
    padding: spacing.md,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  shortcutSettingLargeText: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  shortcutSettingTextGroup: {
    flex: 1,
    flexShrink: 1,
    minWidth: 180,
  },
  shortcutSettingTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto', writingDirection: 'rtl',
  },
  shortcutSettingDescription: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto', writingDirection: 'rtl',
  },
  shortcutSwitch: {
    minWidth: 51,
    minHeight: 48,
    alignSelf: 'center',
  },
  permissionWarning: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.xs, color: colors.dangerText, textAlign: 'auto', writingDirection: 'rtl',
    lineHeight: typography.sizes.xs * typography.lineHeights.ui, marginBottom: spacing.sm,
  },
  windowEditor: { padding: spacing.md, gap: spacing.md },
  windowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'flex-start', gap: spacing.sm },
  windowLabel: { width: '100%', fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl' },
  windowBound: { flex: 1, minWidth: 0, gap: spacing.xs },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.md },
  typeRow: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choicePill: { flexShrink: 1, maxWidth: '100%', borderWidth: 1, borderColor: colors.textSecondary, backgroundColor: colors.surface, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', minHeight: 48, minWidth: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  selectedPill: { borderColor: colors.primary, backgroundColor: colors.primary },
  disabledPill: { opacity: 0.5 },
  choiceText: { color: colors.textPrimary, fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, textAlign: 'center', flexShrink: 1 },
  selectedText: { color: colors.background },
  habitRow: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hint: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.xs, color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl' },
  backupCard: { padding: spacing.md, gap: spacing.sm },
  backupScope: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary,
    textAlign: 'auto', writingDirection: 'rtl', lineHeight: typography.sizes.sm * 1.75 },
  importInput: { minHeight: 90, padding: spacing.sm, textAlignVertical: 'top', textAlign: 'right' /* TextInput: فيزيائي، صحيح على الجهاز — لا يُقلب */, color: colors.textPrimary,
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, backgroundColor: colors.surfaceHighlight,
    borderColor: colors.surfaceBorder, borderWidth: 1, borderRadius: radius.md },
  statusText: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.primary, textAlign: 'auto', writingDirection: 'rtl' },
  errorText: { color: colors.dangerText },
  notificationRow: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', padding: spacing.md,
    marginBottom: spacing.sm, flexWrap: 'wrap', gap: spacing.sm },
  rowTitleContainer: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: spacing.sm },
  rowTitle: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.base, color: colors.textPrimary,
    textAlign: 'auto', writingDirection: 'rtl', flexShrink: 1 },
  rowControls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', maxWidth: '100%', gap: spacing.sm },
  switchControl: { flexShrink: 0 },
  timePickerContainer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap', maxWidth: '100%', gap: spacing.xs },
  timeInput: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    color: colors.textPrimary, backgroundColor: colors.surfaceHighlight,
    borderWidth: 1, borderColor: colors.textSecondary,
    borderRadius: radius.sm, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    textAlign: 'center', width: 76, minWidth: 64, flexShrink: 1, minHeight: 48,
  },
  timeInputDisabled: { opacity: 0.4 },
  ampmButton: { flexShrink: 0, justifyContent: 'center', alignItems: 'center', borderRadius: radius.sm, paddingHorizontal: spacing.sm,
    minWidth: 48, minHeight: 48, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.textSecondary },
  ampmButtonAm: { borderColor: colors.textSecondary },
  ampmButtonPm: { borderColor: colors.textSecondary },
  ampmButtonDisabled: { opacity: 0.4 },
  ampmText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textPrimary },
  fontSizeRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  alignmentRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.md },
  alignmentPillWrapper: { flex: 1, minWidth: 96, minHeight: 48 },
  alignmentText: { fontSize: typography.sizes.sm },
  fontPillWrapper: { flexGrow: 1, flexBasis: 60, maxWidth: 76, minWidth: 48, minHeight: 48 },
  fontPill: { minHeight: 48, borderRadius: radius.full, borderWidth: 1, borderColor: colors.textSecondary, justifyContent: 'center', alignItems: 'center', width: '100%', paddingVertical: spacing.xs },
  fontPillText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base },
  androidGlowFix: { borderWidth: 1.5, borderColor: colors.primary },
  previewCard: { padding: spacing.lg, borderStartWidth: 3, borderStartColor: colors.primary },
  previewText: {
    fontFamily: typography.fonts.athkar, color: colors.textPrimary,
    // المحاذاة الطبيعية (يمين للعربية) — 'right' يعكسها React Native على Android مع RTL فتظهر يساراً.
    textAlign: 'auto', writingDirection: 'rtl',
  },
  restoreSection: { marginTop: spacing.xl, padding: spacing.md, borderColor: colors.dangerTextBorder },
  restoreHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs, justifyContent: 'flex-start' },
  restoreSectionTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.dangerText, textAlign: 'auto', writingDirection: 'rtl' },
  restoreCountText: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary,
    textAlign: 'auto', writingDirection: 'rtl', marginBottom: spacing.md },
  restoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.primary,
    minHeight: 48, minWidth: 48, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  restoreButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.background, textAlign: 'auto', writingDirection: 'rtl' },
  sliderContainer: { padding: spacing.md, marginBottom: spacing.md, alignItems: 'center' },
  slider: { width: '100%', height: 48 },
  sliderLabel: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary, marginBottom: spacing.sm },
  resetSection: { marginTop: spacing.xl, padding: spacing.md, borderColor: colors.dangerSoftBorder },
  resetSectionTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.danger, textAlign: 'auto', writingDirection: 'rtl' },
  resetButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.danger,
    minHeight: 48, minWidth: 48, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  resetButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.white, textAlign: 'auto', writingDirection: 'rtl' },
  accountCard: { padding: spacing.md, marginBottom: spacing.md },
  guestCard: { padding: spacing.md, marginBottom: spacing.md, borderColor: colors.secondarySoftBorder },
  accountHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySurface, justifyContent: 'center', alignItems: 'center' },
  guestAvatar: { backgroundColor: colors.secondarySurface },
  accountInfo: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  usernameText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl', width: '100%' },
  emailText: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl', width: '100%', marginTop: 2 },
  guestWarningText: { fontFamily: typography.fonts.ui, fontSize: 12, color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl', width: '100%', marginTop: 4, lineHeight: 16 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  badge: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: spacing.xs, borderWidth: 1, borderRadius: radius.full, paddingVertical: 2, paddingHorizontal: spacing.sm },
  badgeBorder: { borderColor: colors.primarySoftBorder },
  badgeIcon: { flexShrink: 0 },
  accountButtonIcon: { flexShrink: 0 },
  actionIcon: { flexShrink: 0 },
  badgeText: { fontFamily: typography.fonts.ui, fontSize: 10, color: colors.primary, flexShrink: 1 },
  offlineText: { color: colors.secondary },
  syncRetryButton: { minHeight: 48, minWidth: 48, justifyContent: 'center', flexShrink: 1 },
  syncRetryText: { fontFamily: typography.fonts.ui, fontSize: 12, lineHeight: 18, color: colors.dangerText, textAlign: 'auto', writingDirection: 'rtl' },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.dangerBorder,
    borderRadius: radius.md, minHeight: 48, paddingVertical: spacing.sm, marginTop: spacing.md, backgroundColor: colors.dangerSurface },
  pressed: { opacity: 0.85 },
  logoutPressed: { opacity: 0.8 },
  loading: { opacity: 0.6 },
  logoutButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.danger },
  loginLinkButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.primary,
    minHeight: 48, minWidth: 48, borderRadius: radius.md, paddingVertical: spacing.sm, marginTop: spacing.md },
  loginLinkButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.background },
});
