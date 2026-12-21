// app/(tabs)/settings.tsx — «غرفة ضبط اليوم» بتعديلات الجولة ٣:
// رأس «الآن» صادق، «اقرأ براحتك» أولاً، «يومك وتذكيراتك» بشريط يوم خطي
// وصفوف حالة حقيقية، «حسابك وبياناتك» أخيرًا (للزائر: بياناتك على هذا الجهاز).
// بوابة الصدق: كل عنصر يقول حقيقته كاملة حيث يقف؛ لا «قريباً» ولا مرآة يدوية.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, AppState, Linking, Platform, Pressable, ScrollView,
  Share, StyleSheet, Switch, Text, TextInput, View, ActivityIndicator,
} from 'react-native';
import Slider from '@react-native-community/slider';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { createMMKV } from 'react-native-mmkv';
import { momentPalettes, radius, spacing, typography, type Colors, type ThemeChoice } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useStreakStore } from '@/store/useStreakStore';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import { useReaderStore } from '@/store/useReaderStore';
import { useAuthStore } from '@/store/useAuthStore';
import { supabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from '@/utils/supabase';
import {
  clearNotificationIgnoreState, getHabitSuggestion, getNotificationPermissionState,
  requestNotificationPermission,
} from '@/hooks/useNotifications';
import { markWardCountedToday, readIgnoreState } from '@/utils/notificationState';
import type { NotificationSettings } from '@/types/athkar';
import { useUpdates } from '@/hooks/useUpdates';
import UpdateCheckRow from '@/components/ui/UpdateCheckRow';
import { useToast } from '@/components/ui/Toast';
import { getLocalDataOwner, getOwnedStorageKey, loadOwnedString, removeOwnedValue, removeOwnedValueFor, saveOwnedString, saveOwnedStringFor } from '@/utils/localOwnerStorage';
import { SEARCH_HISTORY_KEY } from '@/utils/searchHistoryStorage';
import { pluralize } from '@/utils/pluralize';
import { toArabicDigits } from '@/utils/arabicNumbers';
import {
  DEFAULT_MOMENT_WINDOWS, setMomentBoundary, setMomentWindows,
  setNightModeOverride, useMomentClock, useMomentSettings,
} from '@/utils/moments';
import {
  FONT_MAX, FONT_MIN, MOMENT_LABELS, MOMENT_ORDER, clampFontSize, daySegments,
  describeOccurrence, diffLine, formatTimeArabic, formatWindowArabic, momentAtMinutes,
  nextArrivingReminder, nextMoment, parseTimeToMinutes, reminderState, stepFontSize,
  type Moment, type PermissionState, type ReminderInput,
} from '@/utils/settingsUx';
import { READER_MODES, localDayString, readerGenerationOf, resolveReaderMode, type ReaderMode } from '@/utils/readerMode';
import { createBackup, restoreParsedBackup, RestoreFailedError } from '@/utils/restoreBackup';
import { InvalidBackupError, parseBackup, type ParsedBackup } from '@/utils/backup';

const metaStorage = createMMKV({ id: 'settings-ux-meta' });
// لقطة ما قبل الاستيراد تحمل بيانات صاحبها كاملة: مفاتيحها معزولة بالمالك
// كسائر المخازن، فلا يرثها حساب آخر على الجهاز نفسه ولا يستعيدها.
const LAST_EXPORT_KEY = 'lastBackupExportAt';
const PRE_IMPORT_KEY = 'preImportSnapshot';
const PRE_IMPORT_AT_KEY = 'preImportSnapshotAt';
// لقطة معلّقة أثناء الاستيراد: لا تحلّ محل لقطة التراجع السابقة إلا بعد
// نجاح الاستيراد (أو فشلٍ مع تراجع فاشل)، فاستيراد فاشل بتراجع ناجح لا
// يمحو تراجعًا سابقًا صالحًا. إن مات التطبيق وسط الاستيراد بقيت المعلّقة
// ورُقّيت عند فتح الشاشة — هي بالضبط حالة ما قبل الاستيراد المطلوب التراجع لها.
const PRE_IMPORT_PENDING_KEY = 'preImportSnapshotPending';
const PRE_IMPORT_PENDING_AT_KEY = 'preImportSnapshotPendingAt';

const SEGMENT_COLORS: Record<Moment, string> = {
  morning: momentPalettes.morningDark.primary,
  day: momentPalettes.dayDark.primary,
  evening: momentPalettes.eveningDark.secondary,
  night: '#3B4A63',
};

type Ward = 'morning' | 'evening' | 'sleep';
interface ReminderDef {
  id: string;
  title: string;
  icon: string;
  enabledKey: keyof NotificationSettings;
  hourKey: keyof NotificationSettings;
  minuteKey: keyof NotificationSettings;
  ward?: Ward;
  weekday?: number;
}
const REMINDERS: ReminderDef[] = [
  { id: 'morning', title: 'تذكير أذكار الصباح', icon: 'sunny-outline', ward: 'morning', enabledKey: 'morningEnabled', hourKey: 'morningHour', minuteKey: 'morningMinute' },
  { id: 'evening', title: 'تذكير أذكار المساء', icon: 'partly-sunny-outline', ward: 'evening', enabledKey: 'eveningEnabled', hourKey: 'eveningHour', minuteKey: 'eveningMinute' },
  { id: 'sleep', title: 'تذكير أذكار النوم', icon: 'moon-outline', ward: 'sleep', enabledKey: 'sleepEnabled', hourKey: 'sleepHour', minuteKey: 'sleepMinute' },
  { id: 'friday', title: 'تذكير يوم الجمعة', icon: 'calendar-outline', weekday: 5, enabledKey: 'fridayEnabled', hourKey: 'fridayHour', minuteKey: 'fridayMinute' },
];

const SectionTitle = ({ children }: { children: string }) => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
};

const ChoicePill = ({ label, selected, disabled = false, expanded, busy = false, compact = false, grow = false, onPress, accessibilityLabel }: {
  label: string; selected?: boolean; disabled?: boolean; expanded?: boolean; busy?: boolean;
  compact?: boolean; grow?: boolean;
  onPress?: () => void; accessibilityLabel?: string;
}) => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  return (
    <Pressable accessibilityRole={selected === undefined ? 'button' : 'radio'} accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled, expanded, busy }} disabled={disabled} onPress={onPress}
      style={[styles.choicePill, compact && styles.compactPill, grow && styles.growPill, selected && styles.selectedPill, disabled && styles.disabledPill]}>
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
};

/** زر وقت يفتح منتقي النظام؛ اسمه المنطوق كامل دائمًا. */
const TimeButton = ({ label, hour, minute, onChange }: {
  label: string; hour: number; minute: number; onChange: (hour: number, minute: number) => void;
}) => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [open, setOpen] = useState(false);
  const value = useMemo(() => {
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    return date;
  }, [hour, minute]);
  const handle = (event: DateTimePickerEvent, date?: Date) => {
    setOpen(false);
    if (event.type === 'set' && date) onChange(date.getHours(), date.getMinutes());
  };
  return (
    <View>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.timeButton}
        accessibilityLabel={`${label}: ${formatTimeArabic(hour * 60 + minute)}`}
        accessibilityHint="يفتح منتقي وقت الجهاز لتغييره">
        <Text style={styles.timeButtonText}>{formatTimeArabic(hour * 60 + minute)}</Text>
      </Pressable>
      {open && (
        <DateTimePicker value={value} mode="time" is24Hour={false} onChange={handle} />
      )}
    </View>
  );
};

// ─── رأس «الآن» الصادق ────────────────────────────────────────────────
const NowHeader = ({ permission }: { permission: PermissionState }) => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const now = useMomentClock(30_000);
  const { windows } = useMomentSettings();
  const notifications = useSettingsStore((s) => s.notifications);
  const reminderTypes = useSettingsStore((s) => s.reminderTypes);
  const ignore = readIgnoreState();

  const minutes = now.getHours() * 60 + now.getMinutes();
  const current = momentAtMinutes(windows, minutes);
  const following = nextMoment(windows, minutes);
  const inputs: ReminderInput[] = REMINDERS.map((def) => ({
    id: def.id,
    title: def.title,
    enabled: notifications[def.enabledKey] as boolean,
    hour: notifications[def.hourKey] as number,
    minute: notifications[def.minuteKey] as number,
    weekday: def.weekday,
    type: def.ward ? (reminderTypes[def.ward] ?? 'alarm') : 'alarm',
    pausedUntil: def.ward ? (ignore.pausedUntil[def.ward] ?? null) : null,
    ignores: def.ward ? (ignore.ignores[def.ward] ?? 0) : 0,
  }));
  const arriving = nextArrivingReminder(inputs, permission, now);
  const anyEnabled = inputs.some((r) => r.enabled);

  return (
    <View style={styles.headerCard}>
      <Text accessibilityRole="header" style={styles.nowLine}>
        {`الآن: ${MOMENT_LABELS[current]} — يبدأ ${MOMENT_LABELS[following.moment]} ${formatTimeArabic(following.startsAtMinutes)}`}
      </Text>
      {arriving ? (
        <Text style={styles.nowSub}>
          {`التذكير القادم: ${arriving.reminder.title} — ${describeOccurrence(arriving.at, now)}`}
        </Text>
      ) : !anyEnabled ? (
        <Text style={styles.nowSub}>لا تذكيرات مفعّلة حاليًا.</Text>
      ) : null}
    </View>
  );
};

// ─── اقرأ براحتك ──────────────────────────────────────────────────────
const FontControl = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const saved = useSettingsStore((s) => s.athkarFontSize);
  const setFontSize = useSettingsStore((s) => s.setAthkarFontSize);
  const [draft, setDraft] = useState<number | null>(null);
  const size = draft ?? saved;

  const commit = useCallback((value: number) => {
    const clamped = clampFontSize(value);
    setDraft(null);
    setFontSize(clamped);
    AccessibilityInfo.announceForAccessibility(`حجم خط الأذكار ${toArabicDigits(clamped)}`);
  }, [setFontSize]);

  // نقرة = درجة واحدة للدقة، وضغط مطوّل = تكرار متسارع: من ٢٤ إلى ٦٠
  // كانت ٣٦ نقرة (طبقة ٤، كبير سن). أثناء الضغط مسودة فقط، والحفظ
  // والإعلان عند الإفلات مرة واحدة.
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const heldRef = useRef(false);
  const draftRef = useRef<number | null>(null);
  const stopHold = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (holdInterval.current) clearInterval(holdInterval.current);
    holdTimer.current = null; holdInterval.current = null;
  }, []);
  useEffect(() => stopHold, [stopHold]);
  const startHold = (delta: number) => {
    heldRef.current = false;
    holdTimer.current = setTimeout(() => {
      heldRef.current = true;
      let current = draftRef.current ?? saved;
      const tick = () => {
        current = stepFontSize(current, delta);
        draftRef.current = current;
        setDraft(current);
        if (current <= FONT_MIN || current >= FONT_MAX) stopHold();
      };
      tick();
      holdInterval.current = setInterval(tick, 90);
    }, 450);
  };
  const endHold = () => {
    stopHold();
    if (heldRef.current && draftRef.current !== null) {
      commit(draftRef.current);
      draftRef.current = null;
    }
  };
  const stepPress = (delta: number) => {
    if (heldRef.current) { heldRef.current = false; return; }
    commit(stepFontSize(size, delta));
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>حجم خط الأذكار</Text>
      {/* المعاينة حية مجاورة للتحكم، مخفية عن قارئ الشاشة مع إعلان حي بالقيمة */}
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.previewBox}>
        <Text numberOfLines={3} style={[styles.previewText, { fontSize: size, lineHeight: size * 1.8 }]}>
          هذا نص تجريبي لمعاينة حجم الخط والمحاذاة كما ستقرأه في الأذكار.
        </Text>
      </View>
      <View style={styles.fontRow}>
        <Pressable accessibilityRole="button" style={styles.bigStep}
          accessibilityLabel={`تصغير خط الأذكار، الحالي ${toArabicDigits(size)}، الأدنى ${toArabicDigits(FONT_MIN)}`}
          accessibilityState={{ disabled: size <= FONT_MIN }} disabled={size <= FONT_MIN}
          accessibilityHint="نقرة لدرجة واحدة، وضغط مطوّل للتغيير السريع"
          onPressIn={() => startHold(-1)} onPressOut={endHold}
          onPress={() => stepPress(-1)}>
          <Text style={styles.bigStepText}>−</Text>
        </Pressable>
        <View style={styles.fontValueBox}>
          <Text style={styles.fontValue}>{toArabicDigits(size)}</Text>
          <Text style={styles.fontRange}>{`من ${toArabicDigits(FONT_MIN)} إلى ${toArabicDigits(FONT_MAX)}`}</Text>
        </View>
        <Pressable accessibilityRole="button" style={styles.bigStep}
          accessibilityLabel={`تكبير خط الأذكار، الحالي ${toArabicDigits(size)}، الأقصى ${toArabicDigits(FONT_MAX)}`}
          accessibilityState={{ disabled: size >= FONT_MAX }} disabled={size >= FONT_MAX}
          accessibilityHint="نقرة لدرجة واحدة، وضغط مطوّل للتغيير السريع"
          onPressIn={() => startHold(1)} onPressOut={endHold}
          onPress={() => stepPress(1)}>
          <Text style={styles.bigStepText}>+</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>نقرة على + أو − لدرجة واحدة، واضغط مطوّلًا للتغيير السريع.</Text>
      <Slider
        style={styles.slider}
        minimumValue={FONT_MIN}
        maximumValue={FONT_MAX}
        step={1}
        inverted={Platform.OS === 'web'}
        value={size}
        onValueChange={(value) => setDraft(clampFontSize(value))}
        onSlidingComplete={commit}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.surfaceBorder}
        thumbTintColor={colors.textPrimary}
        accessibilityLabel="منزلق حجم خط الأذكار"
        accessibilityValue={{ min: FONT_MIN, max: FONT_MAX, now: size, text: `حجم ${toArabicDigits(size)}` }}
      />
      <View style={styles.sliderEnds}>
        <Text style={styles.hint}>{toArabicDigits(FONT_MIN)}</Text>
        <Text style={styles.hint}>{toArabicDigits(FONT_MAX)}</Text>
      </View>
    </View>
  );
};

const AppearanceControl = () => {
  const { createStyles, moment } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const choice = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const options: { id: ThemeChoice; label: string; detail: string; swatches: string[] }[] = [
    { id: 'moment', label: 'يتبع اللحظة', detail: 'فاتح نهارًا، وداكن مع إيقاف الحركة ليلًا', swatches: [momentPalettes.morningLight.background, momentPalettes.eveningLight.background, momentPalettes.nightDark.background] },
    { id: 'dark', label: 'داكن دائمًا', detail: 'اختيارك يربح على الليل والنهار', swatches: [momentPalettes.dayDark.background, momentPalettes.nightDark.background] },
    { id: 'light', label: 'فاتح دائمًا', detail: 'اختيارك يربح على الليل — لن يغيّره', swatches: [momentPalettes.dayLight.background, momentPalettes.nightLight.background] },
  ];
  const ladderText = choice === 'moment'
    ? (moment === 'night'
      ? 'الآن ليل، و«يتبع اللحظة» سلّم له: داكن والحركة موقوفة. تقليل حركة جهازك لا يُنقض أبدًا.'
      : '«يتبع اللحظة» وحده يسلّم لليل حين يأتي. تقليل حركة جهازك لا يُنقض أبدًا.')
    : `اختيارك الصريح: ${choice === 'dark' ? 'داكن' : 'فاتح'} — الليل لن يغيّره، والحركة تتبع إعداد جهازك فقط.`;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>المظهر</Text>
      <View style={styles.appearanceRow}>
        {options.map((option) => (
          <Pressable key={option.id} accessibilityRole="radio" onPress={() => setThemeMode(option.id)}
            accessibilityLabel={`المظهر: ${option.label}. ${option.detail}`}
            accessibilityState={{ selected: choice === option.id }}
            style={[styles.appearanceOption, choice === option.id && styles.appearanceSelected]}>
            <View accessible={false} style={styles.swatchRow}>
              {option.swatches.map((color) => (
                <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
              ))}
            </View>
            <Text style={styles.appearanceLabel}>{option.label}</Text>
            <Text style={styles.appearanceDetail}>{option.detail}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>{ladderText}</Text>
    </View>
  );
};

const READER_ROWS: { wardKey: string; category: string; label: string }[] = [
  { wardKey: 'ward:daily', category: 'أذكار الصباح', label: 'واجهة قراءة الصباح والمساء' },
  { wardKey: 'ward:sleep', category: 'أذكار النوم', label: 'واجهة قراءة النوم' },
  { wardKey: 'ward:postPrayer', category: 'أذكار بعد السلام', label: 'واجهة قراءة بعد السلام' },
];

const ReaderModesControl = () => {
  const { createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const modeByWard = useReaderStore((s) => s.modeByWard);
  const setMode = useReaderStore((s) => s.setMode);
  const ownerGeneration = useReaderStore((s) => s.ownerGeneration);
  const readerEpoch = useReaderStore((s) => s.readerEpoch);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const generation = readerGenerationOf(ownerGeneration, readerEpoch);

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>واجهات القراءة</Text>
      {READER_ROWS.map((row) => {
        const current: ReaderMode = resolveReaderMode(modeByWard, row.category);
        const currentName = READER_MODES.find((m) => m.id === current)?.name ?? current;
        const open = openKey === row.wardKey;
        return (
          <View key={row.wardKey} style={styles.readerRow}>
            <Pressable accessibilityRole="button" style={styles.readerRowButton}
              accessibilityLabel={`${row.label}: ${currentName}`}
              accessibilityHint={open ? 'يطوي خيارات الواجهة' : 'يفتح خيارات الواجهة الثلاث'}
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenKey(open ? null : row.wardKey)}>
              <Text style={styles.rowTitle}>{row.label}</Text>
              <Text style={styles.rowValue}>{currentName}</Text>
            </Pressable>
            {open && (
              <View style={styles.readerOptions}>
                {READER_MODES.map((mode) => (
                  <ChoicePill key={mode.id} label={mode.name} selected={current === mode.id}
                    accessibilityLabel={`${row.label}: ${mode.name}. ${mode.behavior}`}
                    onPress={() => setMode(row.wardKey, mode.id, generation)} />
                ))}
                <Text style={styles.hint}>
                  {READER_MODES.map((m) => `${m.name}: ${m.behavior}`).join(' · ')}
                </Text>
              </View>
            )}
          </View>
        );
      })}
      <Text style={styles.hint}>بقية الفئات تُضبط واجهتها من داخل القارئ نفسه، لكل فئة على حدة.</Text>
    </View>
  );
};

const ShortcutControl = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const show = useSettingsStore((s) => s.showAfterPrayerShortcut);
  const setShow = useSettingsStore((s) => s.setShowAfterPrayerShortcut);
  return (
    <View style={[styles.card, styles.switchRow]}>
      <View style={styles.switchTextGroup}>
        <Text style={styles.rowTitle}>اختصار أذكار بعد السلام</Text>
        <Text style={styles.hint}>إظهار اختصار الفئة أسفل الورد الرئيسي في شاشة الآن — {show ? 'مفعّل' : 'مطفأ'}.</Text>
      </View>
      <Switch value={show} onValueChange={setShow} hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
        trackColor={{ false: colors.track, true: colors.primary }} thumbColor={colors.textPrimary}
        accessibilityRole="switch" accessibilityLabel="إظهار اختصار أذكار بعد السلام في شاشة الآن"
        accessibilityState={{ checked: show }} />
    </View>
  );
};

// ─── يومك وتذكيراتك: شريط اليوم + محرر حدود مشتركة ────────────────────
const DayStrip = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { windows } = useMomentSettings();
  const now = useMomentClock(60_000);
  const [editing, setEditing] = useState<Moment | null>(null);
  const { showToast } = useToast();
  const segments = daySegments(windows);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  // الشريط خريطة قراءة فقط: البداية (منتصف الليل) يمينًا مع اتجاه القراءة،
  // والنهاية يسارًا. علامة الآن موضع فيزيائي على الخريطة لا عنصر تفاعلي.
  const nowLeftPercent = Math.min(99.4, Math.max(0.6, (1 - nowMinutes / 1440) * 100));
  const summary = MOMENT_ORDER
    .map((moment) => `${MOMENT_LABELS[moment]} ${formatWindowArabic(windows[moment])}`)
    .join('، ');

  const move = (moment: Moment, bound: 'start' | 'end', minutes: number) => {
    try {
      setMomentBoundary(moment, bound, minutes);
      // زر الخطوة اسمه يحمل الوقت الحالي، لكن TalkBack لا يعيد قراءته
      // بعد النقر: أعلن النتيجة (طبقة ٤، محاكاة TalkBack).
      AccessibilityInfo.announceForAccessibility(
        `${bound === 'start' ? 'بداية' : 'نهاية'} ${MOMENT_LABELS[moment]} الآن ${formatTimeArabic(((minutes % 1440) + 1440) % 1440)}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر حفظ هذا الوقت.';
      showToast({ message, variant: 'error' });
      AccessibilityInfo.announceForAccessibility(message);
    }
  };
  const shift = (moment: Moment, bound: 'start' | 'end', delta: number) => {
    const current = parseTimeToMinutes(windows[moment][bound === 'start' ? 0 : 1]);
    move(moment, bound, current + delta);
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>شريط يومك</Text>
      <View accessible accessibilityRole="summary"
        accessibilityLabel={`خريطة لحظات اليوم من منتصف الليل يمينًا إلى منتصف الليل يسارًا: ${summary}. الآن ${formatTimeArabic(nowMinutes)}.`}
        style={styles.stripWrap}>
        <View style={styles.strip}>
          {segments.map((segment, index) => (
            <View key={`${segment.moment}-${index}`}
              style={[styles.stripSegment, {
                flex: Math.max(segment.endMinutes - segment.startMinutes, 1),
                backgroundColor: SEGMENT_COLORS[segment.moment],
              }]} />
          ))}
          <View style={[styles.nowMarker, { left: `${nowLeftPercent}%`, backgroundColor: colors.textPrimary }]} />
        </View>
        <View style={styles.stripEnds}>
          <Text style={styles.hint}>بداية اليوم: منتصف الليل</Text>
          <Text style={styles.hint}>نهاية اليوم: منتصف الليل</Text>
        </View>
      </View>
      <Text style={styles.hint}>
        نوافذ اللحظات تحكم لحظة التطبيق وألوانه وورد «الآن»؛ أوقات التذكير تحكم متى يرنّ الهاتف — مستقلان، وتغيير أحدهما لا يحرّك الآخر.
      </Text>
      {MOMENT_ORDER.map((moment) => {
        const open = editing === moment;
        const [start, end] = windows[moment];
        return (
          <View key={moment} style={styles.momentRow}>
            <View style={styles.momentRowHead}>
              <View accessible={false} style={[styles.momentDot, { backgroundColor: SEGMENT_COLORS[moment] }]} />
              <View style={styles.switchTextGroup}>
                <Text style={styles.rowTitle}>{MOMENT_LABELS[moment]}</Text>
                <Text style={styles.hint}>{formatWindowArabic(windows[moment])}</Text>
              </View>
              <ChoicePill label={open ? 'إغلاق التحرير' : 'تحرير'} expanded={open}
                accessibilityLabel={`${open ? 'إغلاق تحرير' : 'تحرير'} نافذة ${MOMENT_LABELS[moment]}، ${formatWindowArabic(windows[moment])}`}
                onPress={() => setEditing(open ? null : moment)} />
            </View>
            {open && (
              <View style={styles.momentEditor}>
                <Text style={styles.hint}>
                  تحريك بداية لحظة يحرّك نهاية سابقتها معها، وتحريك نهايتها يحرّك بداية لاحقتها — اليوم يبقى متصلًا دائمًا، ولا لحظة أقصر من ٣٠ دقيقة.
                </Text>
                {(['start', 'end'] as const).map((bound) => {
                  const time = bound === 'start' ? start : end;
                  const minutes = parseTimeToMinutes(time);
                  const boundLabel = bound === 'start'
                    ? `بداية ${MOMENT_LABELS[moment]}`
                    : `نهاية ${MOMENT_LABELS[moment]}`;
                  const momentIndex = MOMENT_ORDER.indexOf(moment);
                  const neighbour = bound === 'start'
                    ? MOMENT_ORDER[(momentIndex + MOMENT_ORDER.length - 1) % MOMENT_ORDER.length]!
                    : MOMENT_ORDER[(momentIndex + 1) % MOMENT_ORDER.length]!;
                  return (
                    <View key={bound} style={styles.boundRow}>
                      <Text style={styles.boundLabel}>
                        {boundLabel}
                        <Text style={styles.hint}>
                          {bound === 'start'
                            ? ` — يحرّك معه نهاية ${MOMENT_LABELS[neighbour]}`
                            : ` — يحرّك معه بداية ${MOMENT_LABELS[neighbour]}`}
                        </Text>
                      </Text>
                      <View style={styles.boundControls}>
                        <ChoicePill compact label="−١٥" accessibilityLabel={`تقديم ${boundLabel} ١٥ دقيقة، الحالي ${formatTimeArabic(minutes)}`}
                          onPress={() => shift(moment, bound, -15)} />
                        <ChoicePill compact label="−٥" accessibilityLabel={`تقديم ${boundLabel} ٥ دقائق، الحالي ${formatTimeArabic(minutes)}`}
                          onPress={() => shift(moment, bound, -5)} />
                        <TimeButton label={boundLabel} hour={Math.floor(minutes / 60)} minute={minutes % 60}
                          onChange={(h, m) => move(moment, bound, h * 60 + m)} />
                        <ChoicePill compact label="+٥" accessibilityLabel={`تأخير ${boundLabel} ٥ دقائق، الحالي ${formatTimeArabic(minutes)}`}
                          onPress={() => shift(moment, bound, 5)} />
                        <ChoicePill compact label="+١٥" accessibilityLabel={`تأخير ${boundLabel} ١٥ دقيقة، الحالي ${formatTimeArabic(minutes)}`}
                          onPress={() => shift(moment, bound, 15)} />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

// ─── صف تذكير بحالة حقيقية ────────────────────────────────────────────
const ReminderRow = ({ def, permission, canAskAgain, refreshPermission }: {
  def: ReminderDef;
  permission: PermissionState;
  canAskAgain: boolean;
  refreshPermission: () => Promise<void>;
}) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const enabled = useSettingsStore((s) => s.notifications[def.enabledKey] as boolean);
  const hour = useSettingsStore((s) => s.notifications[def.hourKey] as number);
  const minute = useSettingsStore((s) => s.notifications[def.minuteKey] as number);
  const type = useSettingsStore((s) => (def.ward ? (s.reminderTypes[def.ward] ?? 'alarm') : 'alarm'));
  const updateSetting = useSettingsStore((s) => s.updateNotificationSetting);
  const setReminderType = useSettingsStore((s) => s.setReminderType);
  const reschedule = useSettingsStore((s) => s.rescheduleAllNotifications);
  const now = useMomentClock(60_000);
  const ignore = readIgnoreState();
  const suggestion = def.ward ? getHabitSuggestion(def.ward) : null;

  const input: ReminderInput = {
    id: def.id, title: def.title, enabled, hour, minute,
    weekday: def.weekday, type,
    pausedUntil: def.ward ? (ignore.pausedUntil[def.ward] ?? null) : null,
    ignores: def.ward ? (ignore.ignores[def.ward] ?? 0) : 0,
  };
  const state = reminderState(input, permission, now);

  const safeReschedule = useCallback(async () => {
    try { await reschedule(); } catch { /* الجدولة غير متاحة على هذه المنصة؛ النية محفوظة والصف يقول الحقيقة */ }
  }, [reschedule]);

  const handleToggle = useCallback(async (value: boolean) => {
    // حفظ النية: التفعيل يبقى محفوظًا حتى لو رُفضت الصلاحية؛
    // الصف يقول الحقيقة وزر الإصلاح بجانبه، ولا محو صامت.
    updateSetting(def.enabledKey, value);
    if (value && def.ward) {
      const at = new Date(); at.setHours(hour, minute, 0, 0);
      if (Date.now() > at.getTime()) markWardCountedToday(def.ward, localDayString(new Date()));
    }
    let granted = permission === 'granted';
    if (value && permission !== 'granted' && canAskAgain) {
      granted = await requestNotificationPermission();
      await refreshPermission();
    }
    await safeReschedule();
    // حالة المفتاح تُنطق وحدها، لكن عاقبة التفعيل (نية محفوظة بلا
    // صلاحية) لا تُسمع إلا بإعلان صريح (طبقة ٤).
    AccessibilityInfo.announceForAccessibility(!value
      ? `تم إطفاء ${def.title}`
      : granted
        ? `تم تفعيل ${def.title}، ${formatTimeArabic(hour * 60 + minute)}`
        : `تم حفظ نية ${def.title}، وصلاحية الإشعارات غير ممنوحة بعد فلن يصلك حتى تمنحها`);
  }, [def.enabledKey, def.ward, def.title, hour, minute, permission, canAskAgain, refreshPermission, safeReschedule, updateSetting]);

  const handleTime = useCallback(async (h: number, m: number) => {
    updateSetting(def.hourKey, h);
    updateSetting(def.minuteKey, m);
    if (enabled && def.ward) {
      const at = new Date(); at.setHours(h, m, 0, 0);
      if (Date.now() > at.getTime()) markWardCountedToday(def.ward, localDayString(new Date()));
    }
    await safeReschedule();
  }, [def.hourKey, def.minuteKey, def.ward, enabled, safeReschedule, updateSetting]);

  const fixPermission = useCallback(async () => {
    if (canAskAgain) {
      await requestNotificationPermission();
      await refreshPermission();
      await safeReschedule();
    } else {
      try { await Linking.openSettings(); } catch { /* لا إعدادات نظام متاحة هنا */ }
    }
  }, [canAskAgain, refreshPermission, safeReschedule]);

  return (
    <View style={styles.card}>
      <View style={styles.switchRow}>
        <Ionicons accessible={false} name={def.icon as keyof typeof Ionicons.glyphMap} size={22} color={colors.primary} />
        <View style={styles.switchTextGroup}>
          <Text style={styles.rowTitle}>{def.title}</Text>
          <Text style={styles.stateShort}>{state.short}</Text>
          <Text style={styles.hint}>{state.detail}</Text>
        </View>
        <Switch value={enabled} onValueChange={handleToggle} hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
          trackColor={{ false: colors.track, true: colors.primary }} thumbColor={colors.textPrimary}
          accessibilityRole="switch"
          accessibilityLabel={`${def.title}، ${formatTimeArabic(hour * 60 + minute)}، ${state.short}`}
          accessibilityState={{ checked: enabled }} />
      </View>
      <View style={styles.reminderControls}>
        <TimeButton label={`وقت ${def.title}`} hour={hour} minute={minute} onChange={handleTime} />
        {!def.ward && <Text style={styles.hint}>كل جمعة، بصوت دائمًا.</Text>}
      </View>
      {def.ward && (
        // النوعان في صف واحد متساويين: كان «منبّه» يلتف وحده مملوءًا
        // فيبدو زر تأكيد لا خيارًا (طبقة ٤، جديد/مستعجل).
        <View style={styles.reminderControls}>
          <ChoicePill grow label="هادئ بلا صوت" selected={type === 'quiet'}
            accessibilityLabel={`نوع ${def.title}: هادئ بلا صوت، يظهر في شريط الإشعارات فقط`}
            onPress={() => setReminderType(def.ward!, 'quiet')} />
          <ChoicePill grow label="منبّه بصوت" selected={type === 'alarm'}
            accessibilityLabel={`نوع ${def.title}: منبّه بصوت`}
            onPress={() => setReminderType(def.ward!, 'alarm')} />
        </View>
      )}
      {state.kind === 'no-permission' && (
        <ChoicePill
          label={canAskAgain ? 'طلب صلاحية الإشعارات' : 'فتح إعدادات الجهاز للإشعارات'}
          accessibilityLabel={canAskAgain
            ? `طلب صلاحية الإشعارات حتى يصلك ${def.title}`
            : `فتح إعدادات الجهاز لمنح صلاحية الإشعارات حتى يصلك ${def.title}`}
          onPress={fixPermission} />
      )}
      {suggestion && def.ward && (
        <ChoicePill
          label={`استخدام آخر وقت قرأت فيه هذا الورد: ${formatTimeArabic(suggestion.hour * 60 + suggestion.minute)}`}
          accessibilityLabel={`تغيير وقت ${def.title} إلى آخر وقت قرأت فيه هذا الورد، ${formatTimeArabic(suggestion.hour * 60 + suggestion.minute)}، بدل ${formatTimeArabic(hour * 60 + minute)}`}
          onPress={() => handleTime(suggestion.hour, suggestion.minute)} />
      )}
    </View>
  );
};

// ─── النسخة الاحتياطية: ملخص، فرق قبل الاستبدال، لقطة استرجاع بلا مؤقّت ──
const BACKUP_SCOPE =
  'تشمل النسخة: أذكارك المضافة والمعدلة والمحذوفة، المفضلة والترتيب المخصص، حجم الخط العام والمخصص لكل ذكر، المظهر، إظهار اختصار أذكار بعد السلام، نوافذ اللحظات والوضع الليلي، أوقات التذكيرات وتفعيلها ونوعها وحالة إيقافها المؤقت، تقدم اليوم، السلاسل وسجل الإكمال والإحصائيات، وسجل البحث، والمجموعات والفئات المخصصة. ' +
  'لا تشمل الحساب أو كلمة المرور أو رموز الدخول أو صلاحية الإشعارات. الاستيراد من الإصدار ٢ يستبدل البيانات المشمولة؛ الإصدار ١ يدمج أذكارك المضافة والمعدلة والمفضلة مع الحالية ولا يمس الإعدادات أو التقدم. استيراد نسخة قديمة لا تحتوي على حقل المجموعات المخصصة سيؤدي لمسح المجموعات والفئات المخصصة الحالية. ونسخة مظهرها «يتبع اللحظة» قد يرفضها إصدار أقدم من التطبيق لا يعرف هذا الاختيار.';

const themeChoiceLabel = (choice: string): string =>
  choice === 'dark' ? 'داكن دائمًا' : choice === 'light' ? 'فاتح دائمًا' : 'يتبع اللحظة';

const backupDiffLines = (incoming: ParsedBackup): string[] => {
  const current = createBackup();
  const lines: (string | null)[] = [
    diffLine('أذكار مضافة', toArabicDigits(Object.keys(current.customAthkar).length), toArabicDigits(Object.keys(incoming.customAthkar).length)),
    diffLine('أذكار معدّلة', toArabicDigits(Object.keys(current.editedAthkar).length), toArabicDigits(Object.keys(incoming.editedAthkar).length)),
    diffLine('أذكار محذوفة', toArabicDigits(Object.keys(current.deletedAthkar).length), toArabicDigits(Object.keys(incoming.deletedAthkar).length)),
    diffLine('المفضلة', toArabicDigits(current.favorites.length), toArabicDigits(incoming.favorites.length)),
  ];
  if (incoming.version === 2) {
    const enabledCount = (n: NotificationSettings) =>
      [n.morningEnabled, n.eveningEnabled, n.sleepEnabled, n.fridayEnabled].filter(Boolean).length;
    lines.push(
      diffLine('حجم الخط', toArabicDigits(current.settings.athkarFontSize), toArabicDigits(incoming.settings.athkarFontSize)),
      diffLine('المظهر', themeChoiceLabel(current.settings.themeMode), themeChoiceLabel(incoming.settings.themeMode)),
      diffLine('تذكيرات مفعّلة', toArabicDigits(enabledCount(current.settings.notifications)), toArabicDigits(enabledCount(incoming.settings.notifications))),
      diffLine('مجموعات مخصصة', toArabicDigits(current.customGroups?.groups.length ?? 0), toArabicDigits(incoming.customGroups?.groups.length ?? 0)),
      diffLine('فئات مخصصة', toArabicDigits(current.customGroups?.categories.length ?? 0), toArabicDigits(incoming.customGroups?.categories.length ?? 0)),
      diffLine('أذكار مكتملة اليوم', toArabicDigits(current.progress.completedToday.length), toArabicDigits(incoming.progress.completedToday.length)),
      diffLine('إجمالي الأذكار المكتملة', toArabicDigits(current.progress.streak.totalAthkarCount), toArabicDigits(incoming.progress.streak.totalAthkarCount)),
    );
  }
  const present = lines.filter((line): line is string => line !== null);
  return present.length > 0 ? present : [incoming.version === 1
    ? 'لا فروق ظاهرة في الأعداد الرئيسية؛ الدمج يشمل بقية الأذكار والمفضلة في النسخة.'
    : 'لا فروق ظاهرة في الأعداد الرئيسية؛ الاستبدال يشمل بقية البيانات المشمولة.'];
};

const BackupCard = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [paste, setPaste] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [lastExport, setLastExport] = useState<string | null>(() => loadOwnedString(metaStorage, LAST_EXPORT_KEY, '') || null);
  const [snapshotAt, setSnapshotAt] = useState<string | null>(() => {
    // ترقية لقطة معلّقة من استيراد مات التطبيق وسطه (انظر تعريف المفتاح).
    const pendingRaw = loadOwnedString(metaStorage, PRE_IMPORT_PENDING_KEY, '');
    if (pendingRaw) {
      const pendingAt = loadOwnedString(metaStorage, PRE_IMPORT_PENDING_AT_KEY, '') || new Date().toISOString();
      saveOwnedString(metaStorage, PRE_IMPORT_KEY, pendingRaw);
      saveOwnedString(metaStorage, PRE_IMPORT_AT_KEY, pendingAt);
      removeOwnedValue(metaStorage, PRE_IMPORT_PENDING_KEY);
      removeOwnedValue(metaStorage, PRE_IMPORT_PENDING_AT_KEY);
      return pendingAt;
    }
    return loadOwnedString(metaStorage, PRE_IMPORT_AT_KEY, '') || null;
  });

  const exportBackup = async () => {
    if (busy) return;
    const ownerAtStart = getLocalDataOwner() ?? 'guest';
    setStatus(null);
    setBusy('export');
    try {
      const text = JSON.stringify(createBackup(), null, 2);
      if (Platform.OS !== 'web' && await Sharing.isAvailableAsync()) {
        const day = new Date().toISOString().slice(0, 10);
        const file = new File(Paths.cache, `azkar-backup-${day}.json`);
        if (file.exists) file.delete();
        file.create();
        file.write(text);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'نسخة احتياطية من أذكارك' });
      } else if (Platform.OS === 'web') {
        // مشاركة الويب غير متاحة في متصفحات كثيرة فكانت النسخة تفشل
        // دائمًا هناك (طبقة ٤): نزّل ملفًا مباشرة.
        const day = new Date().toISOString().slice(0, 10);
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `azkar-backup-${day}.json`;
        anchor.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ message: text, title: 'نسخة احتياطية من أذكارك' });
      }
      const at = new Date().toISOString();
      saveOwnedStringFor(metaStorage, ownerAtStart, LAST_EXPORT_KEY, at);
      setLastExport(at);
      setStatus('تم تجهيز النسخة الاحتياطية للمشاركة أو الحفظ.');
    } catch {
      setStatus('تعذّرت مشاركة النسخة الاحتياطية، ولم يتغير شيء.');
    } finally {
      setBusy(null);
    }
  };

  const stageImport = (text: string) => {
    try {
      // تحليل وتحقق كامل قبل أي تغيير؛ الملخص يُعرض ثم التأكيد بلا مؤقّت.
      setPending(parseBackup(text));
      setStatus('راجع ملخص الفرق أسفل قبل تأكيد الاستيراد أو إلغائه — لم يتغير شيء بعد.');
    } catch (error) {
      setPending(null);
      setStatus(error instanceof SyntaxError || error instanceof InvalidBackupError
        ? 'ملف غير صالح — لم يتغير شيء. تأكد أن هذا ملف نسخة احتياطية من التطبيق.'
        : 'تعذّر قراءة النسخة — لم يتغير شيء.');
    }
  };

  const importFromFile = async () => {
    if (busy) return;
    setStatus(null);
    try {
      if (Platform.OS === 'web') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json,.json';
        input.onchange = async () => {
          try {
            const file = input.files?.[0];
            if (file) stageImport(await file.text());
          } catch {
            setStatus('تعذّرت قراءة الملف — لم يتغير شيء.');
          }
        };
        input.click();
        return;
      }
      const picked = await File.pickFileAsync(undefined, 'application/json');
      const file = Array.isArray(picked) ? picked[0] : picked;
      if (file) stageImport(await file.text());
    } catch {
      setStatus('تعذّر فتح منتقي الملفات — جرّب لصق النص من الخيار المتقدم أسفل.');
    }
  };

  const performImport = async (data: ParsedBackup) => {
    if (busy) return;
    setBusy('import');
    setStatus(null);
    // المالك يُلتقط قبل أي await: تبديل حساب أثناء الاستيراد لا يكتب لقطة
    // صاحبها تحت مفتاح الحساب الجديد فيرثها ويستعيدها (طبقة ٣).
    const ownerAtStart = getLocalDataOwner() ?? 'guest';
    const promoteSnapshot = (raw: string, at: string) => {
      saveOwnedStringFor(metaStorage, ownerAtStart, PRE_IMPORT_KEY, raw);
      saveOwnedStringFor(metaStorage, ownerAtStart, PRE_IMPORT_AT_KEY, at);
      removeOwnedValueFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_KEY);
      removeOwnedValueFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_AT_KEY);
      setSnapshotAt(at);
    };
    let snapshotRaw = '';
    let snapshotTakenAt = '';
    try {
      // لقطة ما قبل الاستيراد تبقى حتى استيراد تالٍ — تراجع بلا ساعة رملية.
      // واسترجاع اللقطة نفسه يلقط الحالة الحالية قبلها، فالتراجع قابل للتراجع.
      // تُكتب معلّقة أولًا ولا تحلّ محل اللقطة السابقة إلا عند النجاح،
      // ففشلٌ بتراجع ناجح لا يمحو تراجعًا سابقًا صالحًا.
      snapshotRaw = JSON.stringify(createBackup());
      snapshotTakenAt = new Date().toISOString();
      saveOwnedStringFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_KEY, snapshotRaw);
      saveOwnedStringFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_AT_KEY, snapshotTakenAt);
      const remindersUpdated = await restoreParsedBackup(data);
      promoteSnapshot(snapshotRaw, snapshotTakenAt);
      setPending(null);
      setPaste('');
      setStatus(remindersUpdated
        ? 'تم الاستيراد بنجاح.'
        : 'تم استيراد البيانات، لكن تعذّر تحديث التذكيرات. راجع أوقاتها وصلاحية الإشعارات.');
    } catch (error) {
      if (error instanceof RestoreFailedError && error.rollbackFailed) {
        // بعض البيانات استُبدلت فعلًا: لقطة ما قبل هذا الاستيراد هي التراجع.
        if (snapshotRaw) promoteSnapshot(snapshotRaw, snapshotTakenAt);
        setStatus('تعذّر إكمال الاستيراد، وقد تكون بعض البيانات استُبدلت بالفعل. صدّر نسخة من الحالة الحالية قبل أي محاولة أخرى، أو استرجع لقطة ما قبل الاستيراد.');
      } else {
        removeOwnedValueFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_KEY);
        removeOwnedValueFor(metaStorage, ownerAtStart, PRE_IMPORT_PENDING_AT_KEY);
        setStatus('تعذّر الاستيراد ولم يتغير شيء. احتفظ بنسختك وحاول مرة أخرى.');
      }
    } finally {
      setBusy(null);
    }
  };

  const restoreSnapshot = () => {
    // الاسترجاع استبدال كامل كالاستيراد: يمر بملخص الفرق والتأكيد نفسهما،
    // لا نقرة واحدة صامتة تمحو الحالة الحالية.
    const raw = loadOwnedString(metaStorage, PRE_IMPORT_KEY, '');
    if (!raw) return;
    try {
      setPending(parseBackup(raw));
      setStatus('هذه لقطة ما قبل آخر استيراد. راجع ملخص الفرق أسفل قبل تأكيد استرجاعها أو إلغائه — لم يتغير شيء بعد.');
    } catch {
      setStatus('لقطة ما قبل الاستيراد غير صالحة — لم يتغير شيء.');
    }
  };

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? iso
      : `${toArabicDigits(date.getDate())}/${toArabicDigits(date.getMonth() + 1)}/${toArabicDigits(date.getFullYear())}`;
  };

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>نسخة احتياطية</Text>
      <Text style={styles.hint}>
        نسخة ملف واحد تحفظ أذكارك وإعداداتك وتقدمك، تستعيدها متى شئت.
        {lastExport ? ` آخر مرة جهّزت نسخة للمشاركة أو الحفظ: ${formatDate(lastExport)}.` : ' لم تجهّز نسخة من هذه الشاشة بعد.'}
      </Text>
      <ChoicePill label={scopeOpen ? 'إخفاء ما تشمله النسخة' : 'ماذا تشمل النسخة؟'}
        accessibilityLabel={scopeOpen ? 'إخفاء النص الكامل لما تشمله النسخة الاحتياطية' : 'عرض النص الكامل لما تشمله النسخة الاحتياطية وما لا تشمله'}
        expanded={scopeOpen}
        onPress={() => setScopeOpen(!scopeOpen)} />
      {scopeOpen && <Text style={styles.hint}>{BACKUP_SCOPE}</Text>}
      <View style={styles.reminderControls}>
        <ChoicePill label={busy === 'export' ? 'جارٍ تجهيز النسخة…' : 'تصدير نسخة احتياطية'}
          disabled={busy !== null} busy={busy === 'export'} onPress={exportBackup} />
        <ChoicePill label="استيراد من ملف" disabled={busy !== null}
          accessibilityLabel="استيراد نسخة احتياطية من ملف، مع ملخص فرق قبل أي استبدال"
          onPress={importFromFile} />
      </View>
      <ChoicePill label={pasteOpen ? 'إخفاء لصق النص المتقدم' : 'خيار متقدم: لصق نص النسخة'} expanded={pasteOpen}
        accessibilityLabel={pasteOpen ? 'إخفاء خانة لصق نص النسخة الاحتياطية' : 'إظهار خانة لصق نص النسخة الاحتياطية كخيار متقدم'}
        onPress={() => setPasteOpen(!pasteOpen)} />
      {pasteOpen && (
        <View style={styles.pasteBox}>
          <TextInput multiline style={styles.importInput}
            accessibilityLabel="نص النسخة الاحتياطية للاستيراد"
            value={paste} editable={busy === null}
            onChangeText={(text) => { setPaste(text); setStatus(null); }}
            placeholder="الصق نص النسخة الاحتياطية هنا…"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none" autoCorrect={false} />
          <ChoicePill label="مراجعة الملصوق قبل الاستيراد"
            disabled={busy !== null || paste.trim().length === 0}
            accessibilityLabel="مراجعة نص النسخة الملصوق وعرض ملخص الفرق قبل الاستبدال"
            onPress={() => stageImport(paste)} />
        </View>
      )}
      {pending && (
        <View style={styles.diffBox}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {pending.version === 1
              ? 'نسخة إصدار ١: ستدمج الأذكار المضافة والمعدلة والمفضلة مع الحالية، ولن تمس الإعدادات أو التقدم.'
              : 'قبل الاستبدال: هذا ما سيتغير'}
          </Text>
          {backupDiffLines(pending).map((line) => (
            <Text key={line} style={styles.hint}>{line}</Text>
          ))}
          <Text style={styles.hint}>سنحتفظ بلقطة من حالتك الحالية يمكنك استرجاعها بعد الاستيراد، بلا مهلة زمنية.</Text>
          <View style={styles.reminderControls}>
            <ChoicePill label={busy === 'import' ? 'جارٍ الاستيراد…' : pending.version === 1 ? 'استيراد ودمج' : 'استيراد واستبدال'}
              disabled={busy !== null} busy={busy === 'import'}
              accessibilityLabel={pending.version === 1
                ? 'تأكيد استيراد النسخة القديمة ودمج أذكارها ومفضلتها مع الحالية'
                : 'تأكيد استيراد النسخة الاحتياطية واستبدال البيانات المشمولة'}
              onPress={() => performImport(pending)} />
            <ChoicePill label="إلغاء" disabled={busy !== null}
              accessibilityLabel="إلغاء الاستيراد دون تغيير أي شيء"
              onPress={() => setPending(null)} />
          </View>
        </View>
      )}
      {snapshotAt && !pending && (
        <ChoicePill label={`استرجاع ما قبل الاستيراد (${formatDate(snapshotAt)})`}
          disabled={busy !== null}
          accessibilityLabel={`استرجاع لقطة ما قبل آخر استيراد، المحفوظة في ${formatDate(snapshotAt)}`}
          onPress={restoreSnapshot} />
      )}
      {status && (
        <Text accessibilityLiveRegion="polite" style={styles.statusText}>{status}</Text>
      )}
    </View>
  );
};

// ─── الشاشة ───────────────────────────────────────────────────────────
const SettingsScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const [permission, setPermission] = useState<PermissionState>('checking');
  const [canAskAgain, setCanAskAgain] = useState(true);

  const lastPermissionRef = useRef<PermissionState>('checking');
  const refreshPermission = useCallback(async () => {
    const state = await getNotificationPermissionState();
    const previous = lastPermissionRef.current;
    lastPermissionRef.current = state.status;
    setPermission(state.status);
    setCanAskAgain(state.canAskAgain);
    if (state.status === 'granted' && previous !== 'granted') {
      // نية محفوظة أثناء الرفض تُجدول فور منح الصلاحية (وأول فتح للشاشة).
      // لا إعادة جدولة كاملة عند كل عودة للواجهة والصلاحية ممنوحة أصلًا:
      // إلغاء+جدولة متوازيان متكرران مخاطرة بلا مكسب.
      try { await useSettingsStore.getState().rescheduleAllNotifications(); } catch { /* منصة بلا جدولة */ }
    }
  }, []);

  useEffect(() => {
    void refreshPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermission();
    });
    return () => subscription.remove();
  }, [refreshPermission]);

  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const resetSkip = useAuthStore((s) => s.resetSkip);
  const retrySync = useAuthStore((s) => s.retrySync);
  const authLoading = useAuthStore((s) => s.loading);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const syncError = useAuthStore((s) => s.syncError);
  const guestMergeError = useAuthStore((s) => s.guestMergeError);
  const { status: updateStatus, errorMessage: updateErrorMessage, checkForUpdates, applyUpdate } = useUpdates();

  const confirm = useCallback((title: string, message: string, actionLabel: string, action: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(message)) action();
    } else {
      Alert.alert(title, message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: actionLabel, style: 'destructive', onPress: action },
      ]);
    }
  }, []);

  const handleLogout = useCallback(() => {
    confirm('تسجيل الخروج',
      'هل أنت متأكد من تسجيل الخروج؟ سيتم محاولة رفع بياناتك قبل الخروج، وإن تعذّر الاتصال تبقى محفوظة على هذا الجهاز.',
      'تسجيل خروج', () => { void signOut(); });
  }, [confirm, signOut]);

  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);
  const restoreAllDeleted = useCustomZekrStore((s) => s.restoreAllDeleted);
  const deletedCount = Object.keys(deletedAthkar).length;
  const deletedLabel = pluralize(deletedCount, { one: 'ذكر محذوف', two: 'ذكران محذوفان', few: 'أذكار محذوفة', many: 'ذكرًا محذوفًا' });

  // بطاقة النسخة تحتفظ بحالتها محليًا (آخر تجهيز/لقطة): بلا إعادة تركيب
  // بعد التهيئة تبقى تعرض «آخر مرة جهّزت نسخة» وزر استرجاع لقطة مُسحتا
  // فعلًا من التخزين (طبقة ٥، مقيس في Firefox).
  const [resetEpoch, setResetEpoch] = useState(0);
  const performReset = useCallback(async () => {
    // كل خطوة تُحاوَل ولو فشلت سابقتها: تهيئة نصف منجزة بصمت أسوأ من
    // خطأ معلن، والمستخدم أكّد حذف كل شيء لا بعضه (طبقة ٣).
    const attempt = async (step: () => void | Promise<void>) => {
      try { await step(); } catch { /* أكمل بقية المسح */ }
    };
    await attempt(() => useSettingsStore.getState().clearStore());
    await attempt(() => useCustomZekrStore.getState().clearStore());
    await attempt(() => usePreferenceStore.getState().clearStore());
    await attempt(() => useTasbeehStore.getState().clearStore());
    await attempt(() => useStreakStore.getState().clearStore());
    await attempt(() => useCustomGroupsStore.getState().clearStore());
    await attempt(() => useReaderStore.getState().clearStore());
    await attempt(() => clearNotificationIgnoreState());
    await attempt(() => setMomentWindows(DEFAULT_MOMENT_WINDOWS));
    await attempt(() => setNightModeOverride(null));
    await attempt(() => {
      const searchHistoryStorage = createMMKV({ id: 'search-history-storage' });
      searchHistoryStorage.remove(getOwnedStorageKey(SEARCH_HISTORY_KEY));
      searchHistoryStorage.remove(SEARCH_HISTORY_KEY);
      createMMKV({ id: 'banner-storage' }).remove('bannerDismissed');
      removeOwnedValue(metaStorage, LAST_EXPORT_KEY);
      removeOwnedValue(metaStorage, PRE_IMPORT_KEY);
      removeOwnedValue(metaStorage, PRE_IMPORT_AT_KEY);
      removeOwnedValue(metaStorage, PRE_IMPORT_PENDING_KEY);
      removeOwnedValue(metaStorage, PRE_IMPORT_PENDING_AT_KEY);
    });
    setResetEpoch((epoch) => epoch + 1);
  }, []);

  const handleGlobalReset = useCallback(() => {
    confirm('تهيئة التطبيق بالكامل',
      'سيتم حذف جميع البيانات والإحصائيات والتقدم والخط والمفضلة والإعدادات، كأن التطبيق ثُبّت لأول مرة. لا يمكن التراجع. إن أردت الاحتفاظ بشيء، ألغِ وصدّر نسخة احتياطية أولاً من القسم أعلاه.',
      'إعادة ضبط كل شيء', () => { void performReset(); });
  }, [confirm, performReset]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <NowHeader permission={permission} />

        <SectionTitle>اقرأ براحتك</SectionTitle>
        <FontControl />
        <AppearanceControl />
        <ReaderModesControl />
        <ShortcutControl />

        <SectionTitle>يومك وتذكيراتك</SectionTitle>
        <DayStrip />
        {REMINDERS.map((def) => (
          <ReminderRow key={def.id} def={def} permission={permission}
            canAskAgain={canAskAgain} refreshPermission={refreshPermission} />
        ))}

        <SectionTitle>{user ? 'حسابك وبياناتك' : 'بياناتك على هذا الجهاز'}</SectionTitle>
        {user ? (
          <View style={styles.card}>
            <Text style={styles.rowTitle}>{user.user_metadata?.username || 'مستخدم الأذكار'}</Text>
            <Text style={styles.hint}>{user.email}</Text>
            <Text style={styles.hint}>
              {syncStatus === 'synced' ? 'تمت المزامنة السحابية.'
                : syncStatus === 'syncing' ? 'جارٍ رفع البيانات…'
                : 'المزامنة غير متاحة حاليًا — بياناتك محفوظة على هذا الجهاز.'}
            </Text>
            {!supabaseConfigured && <Text style={styles.hint}>{SUPABASE_NOT_CONFIGURED_MESSAGE}</Text>}
            {guestMergeError && <Text style={styles.hint}>{guestMergeError}</Text>}
            {syncError && (
              <ChoicePill label="إعادة محاولة المزامنة"
                accessibilityLabel={`إعادة محاولة المزامنة: ${syncError}`}
                onPress={retrySync} />
            )}
            <Pressable style={[styles.dangerOutlineButton, authLoading && styles.disabledPill]}
              onPress={handleLogout} disabled={authLoading}
              accessibilityRole="button" accessibilityLabel="تسجيل الخروج من حسابك"
              accessibilityState={{ disabled: authLoading, busy: authLoading }}>
              {authLoading
                ? <ActivityIndicator size="small" color={colors.dangerText} />
                : <Text style={styles.dangerOutlineText}>تسجيل الخروج</Text>}
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.rowTitle}>تقرأ كزائر — بلا حساب، وبلا حاجة إليه</Text>
            <Text style={styles.hint}>
              بياناتك محفوظة على هذا الجهاز فقط؛ حذف التطبيق يزيلها ما لم تصدّر نسخة احتياطية أو تنشئ حسابًا للمزامنة. كل إعدادات هذه الشاشة تعمل كاملة دون حساب.
            </Text>
            {!supabaseConfigured && <Text style={styles.hint}>{SUPABASE_NOT_CONFIGURED_MESSAGE}</Text>}
            {guestMergeError && <Text style={styles.hint}>{guestMergeError}</Text>}
            <ChoicePill label="إنشاء حساب أو تسجيل دخول للمزامنة"
              accessibilityLabel="إنشاء حساب أو تسجيل دخول لمزامنة بياناتك، وهو اختياري"
              disabled={!supabaseConfigured}
              onPress={resetSkip} />
          </View>
        )}
        <BackupCard key={`${user?.id ?? 'guest'}-${resetEpoch}`} />
        {deletedCount > 0 && (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>الأذكار المحذوفة</Text>
            <Text style={styles.hint}>{`يوجد ${deletedLabel} يمكنك استعادته.`}</Text>
            <ChoicePill label="استعادة جميع الأذكار المحذوفة"
              onPress={() => confirm('استعادة الأذكار المحذوفة',
                `سيتم استعادة ${deletedLabel}.`, 'استعادة', restoreAllDeleted)} />
          </View>
        )}
        <Text accessibilityRole="header" style={styles.cardTitle}>تحديثات التطبيق</Text>
        <UpdateCheckRow status={updateStatus} errorMessage={updateErrorMessage}
          onPress={updateStatus === 'available' ? applyUpdate : checkForUpdates} />

        <SectionTitle>منطقة الخطر</SectionTitle>
        <View style={[styles.card, styles.dangerCard]}>
          <Text style={styles.dangerTitle}>تهيئة التطبيق بالكامل</Text>
          <Text style={styles.hint}>
            تصفير كل شيء كأنه ثُبّت لأول مرة: التقدم والسلاسل والإحصائيات والإعدادات والمفضلة والتعديلات. صدّر نسخة احتياطية أولاً إن أردت الاحتفاظ بها.
          </Text>
          <Pressable style={styles.resetButton} onPress={handleGlobalReset}
            accessibilityRole="button"
            accessibilityLabel="تهيئة التطبيق بالكامل وحذف كل البيانات، مع تأكيد قبل التنفيذ">
            <Ionicons accessible={false} name="trash-bin-outline" size={18} color={colors.white} />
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
  scrollContent: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  headerCard: { gap: spacing.xs, paddingTop: spacing.sm },
  screenTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.xl,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl',
  },
  nowLine: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl',
  },
  nowSub: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm,
    color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl',
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.lg,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl', marginTop: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder,
    borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm,
  },
  cardTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl',
  },
  rowTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl', flexShrink: 1,
  },
  rowValue: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    color: colors.primary, textAlign: 'auto', writingDirection: 'rtl',
  },
  hint: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm,
    color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl', flexShrink: 1,
  },
  stateShort: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm,
    color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl', flexShrink: 1,
  },
  statusText: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm,
    color: colors.primary, textAlign: 'auto', writingDirection: 'rtl',
  },
  choicePill: {
    flexShrink: 1, maxWidth: '100%', borderWidth: 1, borderColor: colors.textSecondary,
    backgroundColor: colors.surface, borderRadius: radius.full, alignItems: 'center',
    justifyContent: 'center', minHeight: 48, minWidth: 48,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
  },
  selectedPill: { borderColor: colors.primary, backgroundColor: colors.primary },
  compactPill: { paddingHorizontal: spacing.sm },
  growPill: { flexGrow: 1, flexBasis: 120 },
  disabledPill: { opacity: 0.5 },
  choiceText: {
    color: colors.textPrimary, fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm, textAlign: 'center', flexShrink: 1,
  },
  selectedText: { color: colors.onAccent },
  // الخط والمعاينة
  previewBox: {
    direction: 'rtl',
    // الحافة الفيزيائية اليمنى هي بداية السطر العربي على كل منصة (الويب لا يفرض RTL).
    borderRightWidth: 3, borderRightColor: colors.primary,
    paddingRight: spacing.md, paddingVertical: spacing.xs,
  },
  previewText: {
    fontFamily: typography.fonts.athkar, color: colors.textAthkar,
    textAlign: 'auto', writingDirection: 'rtl',
  },
  fontRow: { direction: 'rtl', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  bigStep: {
    width: 64, height: 64, borderRadius: radius.full, borderWidth: 1,
    borderColor: colors.primary, backgroundColor: colors.primarySurface,
    alignItems: 'center', justifyContent: 'center',
  },
  bigStepText: { fontFamily: typography.fonts.uiBold, fontSize: 32, color: colors.primary },
  fontValueBox: { alignItems: 'center', flexShrink: 1 },
  fontValue: { fontFamily: typography.fonts.uiBold, fontSize: 36, color: colors.textPrimary },
  fontRange: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary },
  slider: { width: '100%', height: 48 },
  sliderEnds: { direction: 'rtl', flexDirection: 'row', justifyContent: 'space-between' },
  // المظهر
  appearanceRow: { direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  appearanceOption: {
    flexGrow: 1, flexBasis: 140, minHeight: 48, borderWidth: 1,
    borderColor: colors.surfaceBorder, borderRadius: radius.md,
    padding: spacing.sm, gap: spacing.xs,
  },
  appearanceSelected: { borderColor: colors.primary, borderWidth: 2 },
  swatchRow: { flexDirection: 'row', gap: spacing.xs },
  swatch: { width: 28, height: 28, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.surfaceBorder },
  appearanceLabel: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl' },
  appearanceDetail: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary, textAlign: 'auto', writingDirection: 'rtl' },
  // واجهات القراءة والمفاتيح
  readerRow: { gap: spacing.sm },
  readerRowButton: {
    direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between', gap: spacing.sm, minHeight: 48,
  },
  readerOptions: { gap: spacing.sm },
  switchRow: { direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  switchTextGroup: { flex: 1, minWidth: 160, gap: 2 },
  // شريط اليوم
  stripWrap: { gap: spacing.xs },
  strip: {
    // بداية اليوم يمينًا مع اتجاه القراءة على كل منصة (الويب لا يفرض RTL).
    direction: 'rtl',
    flexDirection: 'row', height: 28, borderRadius: radius.full,
    overflow: 'hidden', position: 'relative',
  },
  stripSegment: { height: '100%' },
  nowMarker: {
    position: 'absolute', top: 0, bottom: 0, width: 3, transform: [{ translateX: -1.5 }],
  },
  stripEnds: { direction: 'rtl', flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  momentRow: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.surfaceBorder, paddingTop: spacing.sm },
  momentRowHead: { direction: 'rtl', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  momentDot: { width: 16, height: 16, borderRadius: 8 },
  momentEditor: { gap: spacing.sm },
  boundRow: { gap: spacing.xs },
  boundLabel: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textPrimary, textAlign: 'auto', writingDirection: 'rtl' },
  boundControls: { direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  timeButton: {
    minHeight: 48, minWidth: 88, borderWidth: 1, borderColor: colors.textSecondary,
    borderRadius: radius.md, backgroundColor: colors.surfaceHighlight,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm,
  },
  timeButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary },
  // التذكيرات والنسخة
  reminderControls: { direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  pasteBox: { gap: spacing.sm },
  importInput: {
    minHeight: 90, padding: spacing.sm, textAlignVertical: 'top',
    color: colors.textPrimary, fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm,
    backgroundColor: colors.surfaceHighlight, borderColor: colors.surfaceBorder,
    borderWidth: 1, borderRadius: radius.md,
  },
  diffBox: {
    gap: spacing.xs, borderWidth: 1, borderColor: colors.primarySoftBorder,
    borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.primarySurfaceSoft,
  },
  dangerCard: { borderColor: colors.dangerSoftBorder },
  dangerTitle: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.dangerText, textAlign: 'auto', writingDirection: 'rtl' },
  dangerOutlineButton: {
    minHeight: 48, borderWidth: 1, borderColor: colors.dangerBorder,
    borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.dangerSurface, paddingVertical: spacing.sm,
  },
  dangerOutlineText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.dangerText },
  resetButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    backgroundColor: colors.danger, minHeight: 48, borderRadius: radius.md,
    paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
  },
  resetButtonText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.white },
});
