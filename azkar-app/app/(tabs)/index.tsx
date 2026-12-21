// app/(tabs)/index.tsx
// Now: the clock-based moment, its ward, and the rest of today at a glance.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { NotificationBanner } from '@/components/ui/NotificationBanner';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { getMergedAthkar } from '@/utils/athkarHelpers';
import {
  getCurrentMoment,
  getMomentLabel,
  setNightModeOverride,
  useMomentClock,
  useMomentSettings,
  type Moment,
} from '@/utils/moments';
import { pluralize } from '@/utils/pluralize';
import { formatArabicDay, formatArabicNumber, formatFractionArabic, toArabicDigits } from '@/utils/arabicNumbers';
import { reminderStatus, type ReminderPermission } from '@/utils/reminderLabel';

type WardKey = 'morning' | 'evening' | 'sleep';
type WardRouteKey = 'morning' | 'evening' | 'night';
type AthkarList = ReturnType<typeof getMergedAthkar>;

const WARDS: Record<WardKey, { category: string; title: string; moment: Moment }> = {
  morning: { category: 'أذكار الصباح', title: 'ورد الصباح', moment: 'morning' },
  evening: { category: 'أذكار المساء', title: 'ورد المساء', moment: 'evening' },
  sleep: { category: 'أذكار النوم', title: 'ورد النوم', moment: 'night' },
};

const MOMENT_NAMES: Record<Moment, string> = {
  morning: 'وقت الصباح',
  day: 'وقت النهار',
  evening: 'وقت المساء',
  night: 'وقت النوم',
};

const NEXT_WARD: Record<Moment, WardKey> = {
  morning: 'evening',
  day: 'evening',
  evening: 'sleep',
  night: 'morning',
};

const WARD_ROUTE: Record<WardKey, WardRouteKey> = {
  morning: 'morning',
  evening: 'evening',
  sleep: 'night',
};

const AFTER_PRAYER_CATEGORY = 'الأذكار بعد السلام من الصلاة';

const zekrCount = (count: number) => pluralize(count, {
  one: 'ذكر',
  two: 'ذكران',
  few: 'أذكار',
  many: 'ذكرًا',
});

const clockTime = (date: Date) => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return toArabicDigits(`${hours}:${minutes}`);
};

export default function NowScreen() {
  const { colors, quietNight, createStyles, fontScale, mode, reduceMotion } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const now = useMomentClock();
  const moment = getCurrentMoment(now);
  const { windows } = useMomentSettings();

  // Every existing store is read-only here. Progress uses the same merged list
  // (including custom edits/deletions) as the reading screen.
  const dailyProgress = useTasbeehStore((state) => state.dailyProgress);
  const lastResetDate = useTasbeehStore((state) => state.lastResetDate);
  const customAthkar = useCustomZekrStore((state) => state.customAthkar);
  const editedAthkar = useCustomZekrStore((state) => state.editedAthkar);
  const deletedAthkar = useCustomZekrStore((state) => state.deletedAthkar);
  const notifications = useSettingsStore((state) => state.notifications);
  const showAfterPrayerShortcut = useSettingsStore((state) => state.showAfterPrayerShortcut);
  const completionHistory = useStreakStore((state) => state.completionHistory);
  const graceNoticeFor = useStreakStore((state) => state.graceNoticeFor);
  const dismissGraceNotice = useStreakStore((state) => state.dismissGraceNotice);
  const [showHint, setShowHint] = useState(true);
  // إذن الإشعارات الفعلي: علم الإعدادات وحده لا يكفي، فقديم سُحب إذنه
  // كان يرى «مفعّل الساعة…» بجوار بانر التفعيل حتى زيارة الإعدادات.
  const [reminderPermission, setReminderPermission] = useState<ReminderPermission>(null);
  const anyReminderEnabled = notifications.morningEnabled || notifications.eveningEnabled ||
    notifications.sleepEnabled || notifications.fridayEnabled;
  useFocusEffect(useCallback(() => {
    if (!anyReminderEnabled) return;
    let alive = true;
    const check = async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (alive) setReminderPermission(status);
      } catch {
        if (alive) setReminderPermission('undetermined');
      }
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => { alive = false; subscription.remove(); };
  }, [anyReminderEnabled]));

  // BH2-14: reset the daily counters if the app stayed open across midnight;
  // without this the Now screen keeps showing yesterday's completion.
  const checkAndResetIfNewDay = useTasbeehStore((s) => s.checkAndResetIfNewDay);
  useFocusEffect(useCallback(() => {
    checkAndResetIfNewDay();
  }, [checkAndResetIfNewDay]));

  const storeSnapshot = useMemo(
    () => ({ customAthkar, editedAthkar, deletedAthkar }),
    [customAthkar, editedAthkar, deletedAthkar],
  );
  const wardProgress = useMemo(() => {
    const result = {} as Record<WardKey, AthkarList>;
    for (const key of Object.keys(WARDS) as WardKey[]) {
      result[key] = lastResetDate === getTodayString()
        ? getMergedAthkar(WARDS[key].category, dailyProgress, storeSnapshot)
        : getMergedAthkar(WARDS[key].category, {}, storeSnapshot);
    }
    return result;
  }, [dailyProgress, lastResetDate, storeSnapshot]);

  const isWardDone = useCallback((key: WardKey) => {
    const list = wardProgress[key];
    return list.length > 0 && list.every((zekr) => zekr.isCompleted);
  }, [wardProgress]);

  const hasAnyCompletion = (Object.keys(WARDS) as WardKey[]).some((key) =>
    wardProgress[key].some((zekr) => zekr.isCompleted)
  );
  useEffect(() => {
    if (hasAnyCompletion) setShowHint(false);
  }, [hasAnyCompletion]);

  const currentWardKey: WardKey | null = moment === 'day' ? null : moment === 'night' ? 'sleep' : moment;
  const currentWard = currentWardKey ? WARDS[currentWardKey] : null;
  const currentList = currentWardKey ? wardProgress[currentWardKey] : [];
  const completedCount = currentList.filter((zekr) => zekr.isCompleted).length;
  const firstIncomplete = currentList.find((zekr) => !zekr.isCompleted);
  const firstIncompleteIndex = firstIncomplete
    ? currentList.findIndex((zekr) => zekr.id === firstIncomplete.id)
    : -1;
  const currentDone = currentWardKey ? isWardDone(currentWardKey) : false;
  const nextWardKey = NEXT_WARD[moment];
  const nextWard = WARDS[nextWardKey];
  const nextTime = windows[WARD_ROUTE[nextWardKey]][0];
  const reminderEnabled = nextWardKey === 'morning'
    ? notifications.morningEnabled
    : nextWardKey === 'evening'
      ? notifications.eveningEnabled
      : notifications.sleepEnabled;
  // وقت التذكير نفسه من الإعدادات، لا بداية نافذة الورد — مصدر واحد
  // للحالة والوقت فلا تناقض بين الرئيسية والإعدادات.
  const reminderTime = toArabicDigits(
    `${String(nextWardKey === 'morning' ? notifications.morningHour
      : nextWardKey === 'evening' ? notifications.eveningHour
        : notifications.sleepHour).padStart(2, '0')}:${
      String(nextWardKey === 'morning' ? notifications.morningMinute
        : nextWardKey === 'evening' ? notifications.eveningMinute
          : notifications.sleepMinute).padStart(2, '0')}`,
  );
  const todayRecord = completionHistory[getTodayString()];
  const daySummary: Array<{ key: WardKey; label: string; done: boolean }> = [
    { key: 'morning', label: 'صباح', done: isWardDone('morning') || todayRecord?.morning === true },
    { key: 'evening', label: 'مساء', done: isWardDone('evening') || todayRecord?.evening === true },
    { key: 'sleep', label: 'نوم', done: isWardDone('sleep') || todayRecord?.sleep === true },
  ];

  const openWard = useCallback((key: WardKey, restart = false) => {
    const list = wardProgress[key];
    const first = list.find((zekr) => !zekr.isCompleted) ?? list[0];
    router.push({
      pathname: '/athkar/[category]',
      params: {
        category: WARDS[key].category,
        // Reader contract for Stream C: scroll to this existing merged-list ID.
        highlight: restart ? list[0]?.id : first?.id,
        restart: restart ? '1' : undefined,
      },
    });
  }, [router, wardProgress]);

  const openAfterPrayer = useCallback(() => {
    router.push({
      pathname: '/athkar/[category]',
      params: { category: AFTER_PRAYER_CATEGORY },
    });
  }, [router]);

  const browseLibrary = useCallback(() => {
    // FINDING-01 fix: the Library tab exists since Wave 2 — go to it, not /group/daily.
    router.push('/(tabs)/library');
  }, [router]);

  const confirmRestart = useCallback(() => {
    if (!currentWardKey || !currentWard) return;
    Alert.alert(
      'إعادة من البداية',
      'سيفتح الورد من أوله دون حذف تقدمك المحفوظ.',
      [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'افتح من البداية', onPress: () => openWard(currentWardKey, true) },
      ],
    );
  }, [currentWard, currentWardKey, openWard]);

  const toggleQuietNight = useCallback(() => {
    setNightModeOverride(!quietNight);
  }, [quietNight]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <NotificationBanner />

        {graceNoticeFor && (
          <View style={styles.graceNotice} accessibilityRole="summary">
            <Ionicons accessible={false} name="shield-checkmark-outline" size={22} color={colors.primary} />
            <Text style={styles.graceNoticeText}>
              حُمِيت سلسلتك: استُخدم يوم سماح عن يوم {formatArabicDay(graceNoticeFor)}، ولم يُحسب يومًا مكتملًا.
            </Text>
            <Pressable
              onPress={dismissGraceNotice}
              style={({ pressed }) => [styles.graceNoticeButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="فهمت، إخفاء إعلان يوم السماح"
            >
              <Text style={styles.graceNoticeButtonText}>فهمت</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.momentStrip} accessibilityRole="summary">
          <View style={styles.momentTextGroup}>
            <Text style={styles.momentTitle} accessibilityLabel={`الآن: ${MOMENT_NAMES[moment]}`}>
              الآن: {MOMENT_NAMES[moment]}
            </Text>
            <Text style={styles.momentSubtitle}>{getMomentLabel(moment)} · حسب الساعة</Text>
          </View>
          <View style={styles.clockGroup}>
            <Ionicons accessible={false} name="time-outline" size={20} color={colors.secondary} />
            <Text style={styles.clock} accessibilityLabel={`الساعة ${clockTime(now)}`}>
              {clockTime(now)}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => router.push('/search')}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="البحث"
          >
            <Ionicons accessible={false} name="search-outline" size={23} color={colors.textPrimary} />
            <Text style={styles.iconButtonLabel}>البحث</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/favorites')}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="المفضلة"
          >
            <Ionicons accessible={false} name="star-outline" size={23} color={colors.secondary} />
            <Text style={styles.iconButtonLabel}>المفضلة</Text>
          </Pressable>
        </View>

        {showHint && !hasAnyCompletion && (
          <View style={styles.hint} accessibilityRole="text">
            <Ionicons accessible={false} name="information-circle-outline" size={20} color={colors.primary} />
            <Text style={styles.hintText}>
              {currentWard
                ? `ابدأ ${currentWard.title}، ثم انقر أي بطاقة للعدّ.`
                : 'تصفح المكتبة، ثم انقر أي بطاقة للعدّ.'}
            </Text>
          </View>
        )}

        {currentWard && currentWardKey ? (
          <Pressable
            onPress={() => openWard(currentWardKey)}
            disabled={currentList.length === 0}
            style={({ pressed }) => [styles.hero, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`فتح ${currentWard.title}: ${formatFractionArabic(completedCount, currentList.length)} مكتمل`}
          >
            <View style={styles.heroHeading}>
              <View style={styles.heroTitleGroup}>
                <Text style={styles.eyebrow}>{getMomentLabel(moment)}</Text>
                <Text style={styles.heroTitle}>{currentWard.title}</Text>
              </View>
              {currentDone && (
                <Ionicons accessible={false} name="checkmark-circle" size={30} color={colors.primary} />
              )}
            </View>
            <Text style={styles.heroMeta}>{zekrCount(currentList.length)}</Text>
            <View
              style={styles.progressTrack}
              accessibilityRole="progressbar"
              accessibilityLabel={`تقدم ${currentWard.title}`}
              accessibilityValue={{ min: 0, max: currentList.length, now: completedCount }}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${currentList.length ? (completedCount / currentList.length) * 100 : 0}%` },
                ]}
              />
            </View>
            <Text style={styles.progressText}>
              {completedCount === 0
                ? `لم يبدأ بعد · ${formatFractionArabic(completedCount, currentList.length)} مكتمل`
                : `${formatFractionArabic(completedCount, currentList.length)} مكتمل`}
            </Text>
            <Pressable
              onPress={() => openWard(currentWardKey)}
              disabled={currentList.length === 0}
              style={({ pressed }) => [styles.primaryButton, fontScale > 1 && styles.wrappingButtonRow, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={currentDone ? `مراجعة ${currentWard.title}` : `ابدأ ${currentWard.title}`}
            >
              <Text style={styles.primaryButtonText}>
                {currentDone ? 'راجع الورد' : 'ابدأ الورد'}
              </Text>
              <Ionicons accessible={false} name="arrow-back" size={21} color={colors.onAccent} />
            </Pressable>
            {completedCount > 0 && !currentDone && (
              <View style={styles.resumeGroup}>
                <Text style={styles.resumeText}>
                  تابع من الذكر {formatArabicNumber(firstIncompleteIndex + 1)}
                </Text>
                <Pressable
                  onPress={confirmRestart}
                  style={({ pressed }) => [styles.secondaryButton, fontScale > 1 && styles.resumeButtonLargeText, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`أعد ${currentWard.title} من البداية دون حذف التقدم`}
                >
                  <Text style={styles.secondaryButtonText}>أعد من البداية</Text>
                </Pressable>
              </View>
            )}
          </Pressable>
        ) : (
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>ما التالي؟</Text>
            <Text style={styles.heroTitle}>وقت هادئ بين الوردين</Text>
            <Text style={styles.daytimeText}>
              {nextWard.title} يبدأ حوالي {toArabicDigits(nextTime)}. يمكنك أيضًا فتح أي ورد من المكتبة.
            </Text>
            {!isWardDone('morning') && (
              <Pressable
                onPress={() => openWard('morning')}
                style={({ pressed }) => [styles.secondaryButton, styles.morningButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="إكمال ورد الصباح غير المكتمل"
              >
                <Text style={styles.secondaryButtonText}>ورد الصباح — لم يكتمل · أتمّه الآن</Text>
              </Pressable>
            )}
            <Pressable
              onPress={browseLibrary}
              style={({ pressed }) => [styles.primaryButton, fontScale > 1 && styles.wrappingButtonRow, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="تصفح المكتبة"
            >
              <Text style={styles.primaryButtonText}>تصفح المكتبة</Text>
              <Ionicons accessible={false} name="library-outline" size={21} color={colors.onAccent} />
            </Pressable>
          </View>
        )}

        {showAfterPrayerShortcut && (
          <Pressable
            onPress={openAfterPrayer}
            style={({ pressed }) => [styles.afterPrayerShortcut, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="فتح الأذكار بعد السلام من الصلاة"
          >
            <Text style={styles.afterPrayerShortcutText}>{AFTER_PRAYER_CATEGORY}</Text>
            <Ionicons accessible={false} name="chevron-back" size={20} color={colors.textSecondary} />
          </Pressable>
        )}

        {moment === 'night' && mode === 'dark' && (
          <Pressable
            onPress={toggleQuietNight}
            style={({ pressed }) => [styles.quietButton, pressed && styles.pressed]}
            accessibilityRole="switch"
            accessibilityLabel="وضع ليلي هادئ"
            accessibilityState={{ checked: quietNight }}
            accessibilityHint="يخفض سطوع الأسطح أكثر أثناء نافذة النوم"
          >
            <Ionicons accessible={false} name="moon-outline" size={23} color={colors.secondary} />
            <View style={styles.quietTextGroup}>
              <Text style={styles.quietTitle}>وضع ليلي هادئ</Text>
              <Text style={styles.quietSubtitle}>
                {quietNight ? 'مفعّل · سطوع أقل' : reduceMotion ? 'إيقاف الحركة تلقائي · اضغط لسطوع أقل' : 'اضغط لسطوع أقل'}
              </Text>
            </View>
            <Ionicons accessible={false}
              name={quietNight ? 'toggle' : 'toggle-outline'}
              size={30}
              color={quietNight ? colors.primary : colors.textSecondary}
            />
          </Pressable>
        )}

        <View style={styles.nextCard}>
          <View style={styles.nextHeading}>
            <Text style={styles.sectionTitle}>بعد ذلك</Text>
            <Ionicons accessible={false} name="arrow-back-circle-outline" size={22} color={colors.primary} />
          </View>
          <Text style={styles.nextTitle}>{nextWard.title}</Text>
          <Text style={styles.nextMeta}>
            يبدأ حوالي {toArabicDigits(nextTime)} · {(() => {
              const status = reminderStatus(reminderEnabled, reminderPermission);
              if (status === 'on') return `تذكير ${nextWard.title} مفعّل الساعة ${reminderTime}`;
              if (status === 'no-permission') {
                return `تذكير ${nextWard.title} مفعّل في الإعدادات لكن إذن الإشعارات غير ممنوح، فلن يصلك`;
              }
              if (status === 'checking') return `تذكير ${nextWard.title}: جارٍ التحقق من إذن الإشعارات`;
              return `تذكير ${nextWard.title} غير مفعّل`;
            })()}
          </Text>
          <Pressable
            onPress={() => openWard(nextWardKey)}
            style={({ pressed }) => [styles.nextOpenButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`فتح ${nextWard.title} الآن`}
          >
            <Text style={styles.nextOpenText}>فتح الورد الآن</Text>
            <Ionicons accessible={false} name="chevron-back" size={19} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.todayCard}>
          <Text style={styles.sectionTitle}>اليوم</Text>
          <View style={[styles.summaryRow, fontScale > 1.15 && styles.summaryRowLargeText]}>
            {daySummary.map((ward) => (
              <View key={ward.key} style={[styles.summaryItem, fontScale > 1.15 && styles.summaryItemLargeText]}>
                <Ionicons accessible={false}
                  name={ward.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={24}
                  color={ward.done ? colors.primary : colors.textSecondary}
                />
                <Text style={styles.summaryLabel}>{ward.label}</Text>
                <Text style={[styles.summaryStatus, ward.done && styles.summaryDone]}>
                  {ward.done ? 'تم' : 'لم يتم'}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <Pressable
          onPress={browseLibrary}
          style={({ pressed }) => [styles.libraryButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="أذكار أخرى، تصفح المكتبة"
        >
          <Ionicons accessible={false} name="library-outline" size={21} color={colors.primary} />
          <Text style={styles.libraryButtonText}>أذكار أخرى · تصفح المكتبة</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.xl,
  },
  graceNotice: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm,
    marginHorizontal: spacing.md, marginTop: spacing.sm, padding: spacing.md,
    backgroundColor: colors.primarySurfaceSoft, borderColor: colors.primaryBorder,
    borderWidth: 1, borderRadius: radius.md,
  },
  graceNoticeText: {
    flex: 1, minWidth: 180, fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm, lineHeight: 20, color: colors.textPrimary,
    textAlign: 'auto',
  },
  graceNoticeButton: {
    minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary,
  },
  graceNoticeButtonText: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.primary,
  },
  momentStrip: {
    minHeight: 72,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: colors.surfaceBorder,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  momentTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  momentTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  momentSubtitle: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  clockGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginStart: spacing.sm,
  },
  clock: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textHighlight,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  topActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // موضع الجهاز الأصلي: flex-end = يسار الشاشة تحت forceRTL.
    // قلبها لليمين في الجولة الأولى كان تغييرًا غير مشخّص — أُرجع.
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    // Light redesign: a visible container — neutralSurface was ~1.03:1
    // against the page background in light mode (invisible buttons).
    // Surface + border reads in both modes (dark: subtle glass edge).
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.textSecondary,
  },
  iconButtonLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textPrimary,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  hintText: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 21,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  hero: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.surfaceBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  heroHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroTitleGroup: {
    flex: 1,
  },
  eyebrow: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.primary,
    textAlign: 'auto',
  },
  heroTitle: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.xl,
    lineHeight: typography.sizes.xl * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  heroMeta: {
    marginTop: spacing.sm,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  progressTrack: {
    height: 10,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    overflow: 'hidden',
    borderRadius: radius.full,
    backgroundColor: colors.track,
    transform: [{ scaleX: -1 }],
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  progressText: {
    marginTop: spacing.sm,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    // FINDING-02 fix: 'right' renders as physical left on Android under forceRTL.
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  primaryButton: {
    minHeight: 52,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  wrappingButtonRow: {
    flexWrap: 'wrap',
    paddingVertical: spacing.sm,
  },
  primaryButtonText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.onAccent,
    textAlign: 'center',
  },
  resumeGroup: {
    marginTop: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  resumeText: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  secondaryButton: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySurface,
  },
  resumeButtonLargeText: {
    flexShrink: 1,
  },
  secondaryButtonText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  daytimeText: {
    marginTop: spacing.md,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * 1.6,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  morningButton: {
    marginTop: spacing.md,
  },
  afterPrayerShortcut: {
    minHeight: 52,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.neutralSurfaceSoft,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
  },
  afterPrayerShortcutText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  quietButton: {
    minHeight: 72,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.secondarySurface,
    borderColor: colors.secondarySoftBorder,
    borderWidth: 1,
  },
  quietTextGroup: {
    flex: 1,
  },
  quietTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  quietSubtitle: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  nextCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.neutralSurfaceStrong,
    borderColor: colors.neutralBorder,
    borderWidth: 1,
  },
  nextHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  nextTitle: {
    marginTop: spacing.sm,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  nextMeta: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  nextOpenButton: {
    minHeight: 48,
    marginTop: spacing.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: spacing.xs,
  },
  nextOpenText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.primary,
    flexShrink: 1,
  },
  todayCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderColor: colors.surfaceBorder,
    borderWidth: 1,
  },
  summaryRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  // At large system font the three columns cannot hold scaled labels side by
  // side (owner screenshot: صبا/مسا/نو clipped) — stack full-width rows.
  summaryRowLargeText: {
    flexDirection: 'column',
    gap: spacing.md,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
  },
  summaryItemLargeText: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryLabel: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'center',
    flexShrink: 1,
  },
  summaryStatus: {
    fontFamily: typography.fonts.ui,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
  summaryDone: {
    color: colors.primary,
  },
  libraryButton: {
    minHeight: 48,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  libraryButtonText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.primary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
