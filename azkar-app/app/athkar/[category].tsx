// app/athkar/[category].tsx — قارئ الواجهات الثلاث: الصفحة / المحراب / السبحة
import React, { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Share, Alert, Pressable, Platform, AccessibilityInfo, findNodeHandle } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { ZekrEditModal } from '@/components/features/ZekrEditModal';
import { ProgressHeader } from '@/components/reader/ProgressHeader';
import { ReaderDock } from '@/components/reader/ReaderDock';
import { ViewModeSheet } from '@/components/reader/ViewModeSheet';
import { PageMode, type ReaderItem } from '@/components/reader/PageMode';
import { FocusMode } from '@/components/reader/FocusMode';
import { TasbihMode } from '@/components/reader/TasbihMode';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { useToast } from '@/components/ui/Toast';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useReaderStore } from '@/store/useReaderStore';
import { useStreakStore } from '@/store/useStreakStore';
import { getMergedAthkar } from '@/utils/athkarHelpers';
import { normalizeArabic } from '@/utils/searchHelpers';
import {
  FOCUS_RETRY_DELAYS_MS, READER_MODES, anchorForDhikr, canUndoReceipt, cappedTimerMs, categoryMarkTransition, clampIndex,
  indexAfterModeSwitch, initialRatioForAnchor, isSessionCurrent, localDayString, readerGenerationOf,
  resolveReaderMode, resolveStartIndex, shouldAnnounceWardCompletion, streakWardForCategory,
  targetOf, toArabicDigits, wardKeyForCategory,
  type OwnerSession, type ReaderMode,
} from '@/utils/readerMode';
import { getOwnerSession } from '@/utils/localOwnerStorage';
import { announce } from '@/components/reader/useCountAction';

const FONT_SIZES = [20, 24, 28, 32, 36];

const AthkarScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { category, highlight } = useLocalSearchParams<{ category: string; highlight?: string }>();
  const router = useRouter();
  const goHome = useCallback(() => router.replace('/(tabs)'), [router]);
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back(); else router.replace('/(tabs)');
  }, [router]);

  // عزل إعادة الرسم: الشاشة لا تشترك في خريطة التقدم ولا المرساة ولا الإيصال؛
  // الرأس وDock يشتركان وحدهما، فالعدّة/التمرير لا يعيدان رسم الشاشة كلها.
  const checkAndResetIfNewDay = useTasbeehStore((s) => s.checkAndResetIfNewDay);

  const customAthkar = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar = useCustomZekrStore((s) => s.deletedAthkar);
  const localFontOverrides = useCustomZekrStore((s) => s.localFontOverrides);
  const addCustomZekr = useCustomZekrStore((s) => s.addCustomZekr);
  const editZekr = useCustomZekrStore((s) => s.editZekr);
  const deleteZekr = useCustomZekrStore((s) => s.deleteZekr);
  const restoreZekr = useCustomZekrStore((s) => s.restoreZekr);
  const setLocalFontSize = useCustomZekrStore((s) => s.setLocalFontSize);
  const clearLocalFontSize = useCustomZekrStore((s) => s.clearLocalFontSize);
  const resetCategoryCustomizations = useCustomZekrStore((s) => s.resetCategoryCustomizations);
  const { showToast } = useToast();
  const moveZekr = usePreferenceStore((s) => s.moveZekr);
  const resetCategoryPreferences = usePreferenceStore((s) => s.resetCategoryPreferences);
  const markCategoryComplete = useStreakStore((s) => s.markCategoryComplete);
  const unmarkCategoryComplete = useStreakStore((s) => s.unmarkCategoryComplete);

  const decodedCategory = useMemo(() => {
    const routeCategory = Array.isArray(category) ? category[0] : category;
    if (!routeCategory) return '';
    try { return decodeURIComponent(routeCategory); } catch { return routeCategory; }
  }, [category]);

  // لا عنوان مكدس: ProgressHeader وحده يحمل العنوان وزر الرجوع (لا ازدواج).

  useFocusEffect(useCallback(() => { checkAndResetIfNewDay(); }, [checkAndResetIfNewDay]));

  const customOrders = usePreferenceStore((s) => s.customOrders[decodedCategory]);

  // قائمة أساسية ثابتة بلا تقدم: لا تتغير هويات عناصرها عند كل عدّة.
  const items: ReaderItem[] = useMemo(
    () => getMergedAthkar(decodedCategory, {}, { customAthkar, editedAthkar, deletedAthkar })
      .map(({ currentCount: _c, isCompleted: _d, ...rest }) => rest),
    // customOrders يغيّر الترتيب داخل getMergedAthkar عبر المخزن مباشرة.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [decodedCategory, customAthkar, editedAthkar, deletedAthkar, customOrders],
  );

  const allCompleted = useTasbeehStore((s) =>
    items.length > 0 && items.every((z) => (s.dailyProgress[z.id] ?? 0) >= targetOf(z.count)));

  const wardKey = wardKeyForCategory(decodedCategory);
  // الصباح والمساء يتشاركان الواجهة المحفوظة، مع قراءة مفاتيح ما قبل التوحيد.
  const mode = useReaderStore((s) => resolveReaderMode(s.modeByWard, decodedCategory));
  const setMode = useReaderStore((s) => s.setMode);
  const setAnchor = useReaderStore((s) => s.setAnchor);
  const clearAnchor = useReaderStore((s) => s.clearAnchor);
  const clearLastCounted = useReaderStore((s) => s.clearLastCounted);
  const ownerGeneration = useReaderStore((s) => s.ownerGeneration);
  const readerEpoch = useReaderStore((s) => s.readerEpoch);
  // جيل مركّب: تبديل مالك أو استيراد/تهيئة يعيد تركيب القارئ ويبطل كتابات قديمة.
  const readerGeneration = readerGenerationOf(ownerGeneration, readerEpoch);

  const [modeSheetVisible, setModeSheetVisible] = useState(false);
  const [highlightClearedFor, setHighlightClearedFor] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollSignal, setScrollSignal] = useState(0);
  const [scrollAnimated, setScrollAnimated] = useState(false);
  const initializedFor = useRef<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  // خريطة مراجع تركيز بالمعرّف: تركيز TalkBack يهبط على ذكر الهدف نفسه
  // لا على آخر بطاقة سجّلت مرجعها.
  const focusNodesRef = useRef(new Map<string, unknown>());
  const registerFocusRef = useCallback((id: string, node: unknown) => {
    if (node) focusNodesRef.current.set(id, node);
    else focusNodesRef.current.delete(id);
  }, []);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusSeqRef = useRef(0);
  const cancelFocusRequest = useCallback(() => {
    focusSeqRef.current++;
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = null;
  }, []);
  useEffect(() => cancelFocusRequest, [cancelFocusRequest]);
  const modeButtonNodeRef = useRef<unknown>(null);
  const registerModeButtonRef = useCallback((node: unknown) => {
    modeButtonNodeRef.current = node;
  }, []);
  // هبوط تركيز TalkBack بإعادة محاولة: الهدف قد لا يكون مركّباً بعد
  // (نافذة افتراضية/تبديل وضع/انقلاب فرع)، فمحاولة واحدة تضيع بصمت.
  const landFocus = useCallback((getNode: () => unknown, stillValid: () => boolean) => {
    cancelFocusRequest();
    if (Platform.OS === 'web') return;
    const seq = focusSeqRef.current;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (!enabled || seq !== focusSeqRef.current) return;
      let attempt = 0;
      const tryLand = () => {
        focusTimerRef.current = null;
        if (seq !== focusSeqRef.current || !stillValid()) return;
        const node = getNode();
        const handle = node ? findNodeHandle(node as never) : null;
        if (handle) { AccessibilityInfo.setAccessibilityFocus(handle); return; }
        attempt++;
        const delay = FOCUS_RETRY_DELAYS_MS[attempt];
        if (delay !== undefined) {
          focusTimerRef.current = setTimeout(tryLand, delay - FOCUS_RETRY_DELAYS_MS[attempt - 1]!);
        }
      };
      focusTimerRef.current = setTimeout(tryLand, FOCUS_RETRY_DELAYS_MS[0]);
    }).catch(() => {});
  }, [cancelFocusRequest]);
  const readerGenerationRef = useRef(readerGeneration);
  readerGenerationRef.current = readerGeneration;
  const categoryRef = useRef(decodedCategory);
  categoryRef.current = decodedCategory;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const isCurrentSession = useCallback(
    (captured: OwnerSession) => isSessionCurrent(captured, getOwnerSession()), []);

  const highlightIndex = useMemo(() => {
    if (typeof highlight !== 'string' || !highlight) return -1;
    const target = normalizeArabic(highlight);
    return items.findIndex((item) => normalizeArabic(item.id) === target);
  }, [items, highlight]);

  // موضع البدء: تمييز بحث، وإلا مرساة اليوم، وإلا أول غير مكتمل.
  // مفتاح التهيئة يشمل جيل المالك والتمييز: تبديل حساب أو بحث جديد يعيد التهيئة.
  // readerEpoch داخل المفتاح: استيراد/تهيئة لنفس المالك يعيد حل موضع البدء.
  const initKey = `${ownerGeneration}|${readerEpoch}|${decodedCategory}|${typeof highlight === 'string' ? highlight : ''}`;
  const initKeyRef = useRef(initKey);
  initKeyRef.current = initKey;
  useEffect(() => {
    if (!decodedCategory || items.length === 0) return;
    if (initializedFor.current === initKey) return;
    initializedFor.current = initKey;
    const start = resolveStartIndex({
      ids: items.map((z) => z.id),
      targets: items.map((z) => targetOf(z.count)),
      progress: useTasbeehStore.getState().dailyProgress,
      anchor: useReaderStore.getState().anchorByCategory[decodedCategory],
      highlightIndex,
      today: localDayString(new Date()),
    });
    activeIdRef.current = items[start]?.id ?? null;
    setActiveIndex(start);
    setScrollAnimated(false);
    setScrollSignal((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initKey, items.length]);

  // قصّ الفهرس عند انكماش القائمة، ومتابعة الذكر نفسه عند إعادة الترتيب.
  useEffect(() => {
    if (items.length === 0) return;
    const activeId = activeIdRef.current;
    if (activeId) {
      const idx = items.findIndex((z) => z.id === activeId);
      if (idx >= 0) {
        if (idx !== activeIndex) setActiveIndex(idx);
        return;
      }
    }
    const clamped = clampIndex(activeIndex, items.length);
    if (clamped !== activeIndex) setActiveIndex(clamped);
    const replacement = items[clamped];
    activeIdRef.current = replacement?.id ?? null;
    // مرساة ذكر محذوف لا تبقى: البديل المختار هو هوية الاستئناف.
    if (activeId && replacement) {
      const existing = useReaderStore.getState().anchorByCategory[categoryRef.current];
      setAnchor(categoryRef.current,
        anchorForDhikr(existing, replacement.id, Date.now(), localDayString(new Date())),
        readerGenerationRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const activeItem = items[clampIndex(activeIndex, items.length)];

  const writeAnchor = useCallback((dhikrId: string, ratio: number | undefined, generation: number) => {
    const category = categoryRef.current;
    const existing = useReaderStore.getState().anchorByCategory[category];
    setAnchor(category,
      anchorForDhikr(existing, dhikrId, Date.now(), localDayString(new Date()), ratio),
      generation);
  }, [setAnchor]);

  const goTo = useCallback((index: number) => {
    const list = itemsRef.current;
    const clamped = clampIndex(index, list.length);
    const item = list[clamped];
    if (!item || item.id === activeIdRef.current) return;
    activeIdRef.current = item.id;
    setHighlightClearedFor(initKeyRef.current);
    setActiveIndex(clamped);
    setScrollAnimated(true);
    setScrollSignal((v) => v + 1);
    writeAnchor(item.id, undefined, readerGenerationRef.current); // نسبة ذكر مختلف تبدأ من أوله
    announce(`الذكر ${toArabicDigits(clamped + 1)} من ${toArabicDigits(list.length)}`);
    // نقل تركيز TalkBack لزر عدّ الذكر الجديد عند تنقل صريح فقط، بحارس
    // هدف وجيل وتسلسل: مؤقت سابق يُلغى، ومتأخر بعد تبديل/مغادرة لا يعمل.
    const targetId = item.id;
    const generation = readerGenerationRef.current;
    landFocus(
      () => focusNodesRef.current.get(targetId),
      () => activeIdRef.current === targetId && readerGenerationRef.current === generation,
    );
  }, [writeAnchor, landFocus]);

  const onPrev = useCallback(() => {
    const idx = itemsRef.current.findIndex((z) => z.id === activeIdRef.current);
    goTo((idx >= 0 ? idx : 0) - 1);
  }, [goTo]);
  const onNext = useCallback(() => {
    const idx = itemsRef.current.findIndex((z) => z.id === activeIdRef.current);
    goTo((idx >= 0 ? idx : 0) + 1);
  }, [goTo]);

  const onVisibleId = useCallback((id: string, generation: number) => {
    // إشعار ظهور من جيل سابق لا يُفسَّر على قائمة الجيل الحالي.
    if (generation !== readerGenerationRef.current) return;
    const index = itemsRef.current.findIndex((z) => z.id === id);
    if (index < 0) return;
    if (id !== activeIdRef.current) setHighlightClearedFor(initKeyRef.current);
    activeIdRef.current = id;
    setActiveIndex((current) => (current === index ? current : index));
    writeAnchor(id, undefined, generation); // يحفظ نسبة المحراب/السبحة لنفس الذكر
  }, [writeAnchor]);

  const onScrollRatio = useCallback((id: string, ratio: number, generation: number) => {
    // تقرير فكّ تركيب من جلسة/ذكر سابق لا يكتب مرساة في الجلسة الحالية.
    if (generation !== readerGenerationRef.current) return;
    if (id !== activeIdRef.current) return;
    writeAnchor(id, ratio, generation);
  }, [writeAnchor]);

  const onSelectMode = useCallback((next: ReaderMode) => {
    setModeSheetVisible(false);
    if (next === mode) {
      // إغلاق بلا تبديل: التركيز يعود لزر العرض لا لأعلى الشاشة.
      landFocus(() => modeButtonNodeRef.current, () => true);
      return;
    }
    // لا تبديل يفقد الموضع: المرساة والعدّ في مخازن مشتركة، والنسبة محفوظة.
    // والنشط المكتمل لا يُهبط عليه: التبديل يذهب لأول غير مكتمل بعده.
    const list = itemsRef.current;
    const currentIdx = list.findIndex((z) => z.id === activeIdRef.current);
    const landing = indexAfterModeSwitch({
      ids: list.map((z) => z.id),
      targets: list.map((z) => targetOf(z.count)),
      progress: useTasbeehStore.getState().dailyProgress,
      currentIndex: currentIdx >= 0 ? currentIdx : 0,
    });
    const landingItem = list[landing];
    if (landingItem && landingItem.id !== activeIdRef.current) {
      activeIdRef.current = landingItem.id;
      setActiveIndex(landing);
      writeAnchor(landingItem.id, undefined, readerGenerationRef.current);
    }
    setMode(wardKey, next, readerGenerationRef.current);
    setScrollAnimated(false);
    setScrollSignal((v) => v + 1);
    const info = READER_MODES.find((m) => m.id === next);
    if (info) announce(`طريقة العرض: ${info.name}. ${info.behavior}`);
    // هبوط على زر عدّ الذكر النشط في الوضع الجديد بإعادة محاولة تركيبه.
    const targetId = activeIdRef.current;
    const generation = readerGenerationRef.current;
    if (targetId) {
      landFocus(
        () => focusNodesRef.current.get(targetId),
        () => activeIdRef.current === targetId && readerGenerationRef.current === generation,
      );
    }
  }, [mode, wardKey, setMode, landFocus, writeAnchor]);

  const openModes = useCallback(() => { cancelFocusRequest(); setModeSheetVisible(true); }, [cancelFocusRequest]);
  const closeModes = useCallback(() => {
    setModeSheetVisible(false);
    landFocus(() => modeButtonNodeRef.current, () => true);
  }, [landFocus]);

  // ─── سلسلة الإتمام: الوسم يتبع انتقال اكتمال الورد ذهاباً وإياباً ───
  const markPrevRef = useRef<{ key: string; value: boolean; itemCount: number } | null>(null);
  useEffect(() => {
    const today = localDayString(new Date());
    // readerEpoch في المفتاح: استيراد يعيد تقييم الوسم من الصفر.
    const key = `${ownerGeneration}|${readerEpoch}|${decodedCategory}|${today}`;
    const prev = markPrevRef.current?.key === key ? markPrevRef.current : null;
    const previous = prev ? prev.value : null;
    const transition = categoryMarkTransition(previous, allCompleted);
    const ward = streakWardForCategory(decodedCategory);
    if (ward && transition === 'mark') {
      markCategoryComplete(ward, today);
    } else if (ward && transition === 'unmark') {
      // التراجع عن عدّة الإكمال يسحب وسم الفئة، وإعادة الإكمال تعيده.
      unmarkCategoryComplete(ward, today);
    }
    markPrevRef.current = { key, value: allCompleted, itemCount: items.length };
  }, [allCompleted, decodedCategory, ownerGeneration, readerEpoch, items.length, markCategoryComplete, unmarkCategoryComplete]);

  // ─── لحظة الإتمام: تظهر عند انتقال الاكتمال بالعدّ داخل الجلسة فقط،
  // لا عند دخول ورد مكتمل للمراجعة. «مراجعة» تُخفيها وتبقى في الورد.
  const [completionVisible, setCompletionVisible] = useState(false);
  const completionPrevRef = useRef<{ key: string; value: boolean; itemCount: number } | null>(null);
  useEffect(() => {
    const key = `${ownerGeneration}|${readerEpoch}|${decodedCategory}`;
    const prev = completionPrevRef.current?.key === key ? completionPrevRef.current : null;
    if (shouldAnnounceWardCompletion(prev ? prev.value : null, allCompleted, prev?.itemCount ?? items.length, items.length)) {
      setCompletionVisible(true);
      announce('تقبّل الله منك، أتممت هذا الورد');
    } else if (!allCompleted) {
      setCompletionVisible(false);
    }
    completionPrevRef.current = { key, value: allCompleted, itemCount: items.length };
  }, [allCompleted, decodedCategory, ownerGeneration, readerEpoch, items.length]);

  // ─── إدارة الذكر (كما كانت) ───────────────────────────────
  const [selectedZekrId, setSelectedZekrId] = useState<string | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [isAddMode, setIsAddMode] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [editingZekrData, setEditingZekrData] = useState<{
    id: string; zekr: string; description: string; reference: string; count: number;
  } | null>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const categoryMenuRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['48%'], []);
  const manageSessionRef = useRef<OwnerSession>(getOwnerSession());
  const editSessionRef = useRef<OwnerSession>(getOwnerSession());
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleManage = useCallback((zekrId: string) => {
    manageSessionRef.current = getOwnerSession();
    setSelectedZekrId(zekrId);
    setShowFontPicker(false);
    bottomSheetRef.current?.expand();
  }, []);
  const openCategoryMenu = useCallback(() => {
    manageSessionRef.current = getOwnerSession();
    categoryMenuRef.current?.expand();
  }, []);

  // تبديل حساب أو استيراد/تهيئة والشاشة مركّبة: أغلق الأوراق والمسودات
  // والمؤقتات القديمة (حذف وتركيز) ولا تبقَ مسودة جيل سابق.
  const firstGenerationRef = useRef(readerGeneration);
  useEffect(() => {
    if (firstGenerationRef.current === readerGeneration) return;
    firstGenerationRef.current = readerGeneration;
    cancelFocusRequest();
    // D3: لا مسح لخريطة التركيز ولا تصفير markPrevRef هنا؛ هذا الأثر يعمل
    // بعد أثر الوسم وتسجيل المكونات المعاد تركيبها في نفس commit فيمسح
    // ما سجّلاه. مفتاح الوسم يحمل الجيل، وref null عند الفك ينظّف الخريطة.
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = null;
    bottomSheetRef.current?.close();
    categoryMenuRef.current?.close();
    setSelectedZekrId(null);
    setShowFontPicker(false);
    setModeSheetVisible(false);
    setEditModalVisible(false);
    setEditingZekrData(null);
  }, [readerGeneration, cancelFocusRequest]);

  useEffect(() => () => {
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
  }, []);
  const closeSheet = useCallback(() => {
    bottomSheetRef.current?.close();
    setSelectedZekrId(null);
    setShowFontPicker(false);
  }, []);

  const handleShare = useCallback(async () => {
    const session = manageSessionRef.current;
    const zekr = items.find((z) => z.id === selectedZekrId);
    if (!zekr || !isCurrentSession(session)) return;
    closeSheet();
    const message = [
      zekr.zekr, '',
      ...(zekr.description ? [`الفضل: ${zekr.description}`] : []),
      ...(zekr.reference ? [`المرجع: ${zekr.reference}`] : []),
      '', '📿 من تطبيق أذكار المسلم',
    ].join('\n');
    try { await Share.share({ message }); } catch { if (isCurrentSession(session)) Alert.alert('تعذرت المشاركة', 'حاول مرة أخرى.'); }
  }, [selectedZekrId, items, closeSheet, isCurrentSession]);

  const handleEdit = useCallback(() => {
    const zekr = items.find((z) => z.id === selectedZekrId);
    if (!zekr) return;
    setEditingZekrData({
      id: zekr.id, zekr: zekr.zekr, description: zekr.description ?? '',
      reference: zekr.reference ?? '',
      count: typeof zekr.count === 'number' ? zekr.count : 1,
    });
    editSessionRef.current = manageSessionRef.current;
    setIsAddMode(false);
    setEditModalVisible(true);
    closeSheet();
  }, [items, selectedZekrId, closeSheet]);

  const handleDelete = useCallback(() => {
    const session = manageSessionRef.current;
    const zekrIdToDel = selectedZekrId;
    closeSheet();
    if (!zekrIdToDel || !isCurrentSession(session)) return;
    const isCustom = zekrIdToDel.startsWith('custom-');
    const restoreNote = isCustom
      ? 'يمكنك التراجع عنه خلال ٥ ثوانٍ بعد الحذف.'
      : 'يمكنك استعادته لاحقاً من الإعدادات.';
    const confirmDelete = () => {
      if (!isCurrentSession(session)) return; // تأكيد من جلسة سابقة لا يحذف في الجديدة
      const deletedDay = localDayString(new Date());
      deleteZekr(zekrIdToDel);
      clearLastCounted({ id: zekrIdToDel });
      showToast({
        message: 'تم حذف الذكر', actionLabel: 'تراجع',
        onAction: () => {
          // تراجع لا يعبر اليوم: بعد منتصف الليل لا تُستعاد عدّة أمس لليوم
          // (والمخزن نفسه يحرس نسبة التقدّم بيوم اللقطة دفاعاً ثانياً).
          if (isCurrentSession(session) && localDayString(new Date()) === deletedDay) {
            restoreZekr(zekrIdToDel);
          }
        },
        // مؤقت التراجع مقصوص عند منتصف الليل فلا يعبر اليوم.
        durationMs: cappedTimerMs(5000, new Date()), variant: 'undo',
      });
    };
    const requestedDay = localDayString(new Date());
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    deleteTimerRef.current = setTimeout(() => {
      deleteTimerRef.current = null;
      // مؤقت حذف لا يعبر اليوم: طلب قبل منتصف الليل لا يفتح تأكيداً بعده.
      if (!isCurrentSession(session) || localDayString(new Date()) !== requestedDay) return;
      if (Platform.OS === 'web') {
        if (window.confirm(`هل أنت متأكد من حذف الذكر؟ ${restoreNote}`)) confirmDelete();
      } else {
        Alert.alert('حذف الذكر', `هل أنت متأكد؟ ${restoreNote}`, [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'حذف', style: 'destructive', onPress: confirmDelete },
        ]);
      }
    }, 150);
  }, [closeSheet, selectedZekrId, deleteZekr, restoreZekr, showToast, isCurrentSession, clearLastCounted]);

  const handleMoveUp = useCallback(() => {
    if (selectedZekrId && isCurrentSession(manageSessionRef.current)) {
      moveZekr(decodedCategory, selectedZekrId, 'up', items.map((z) => z.id));
    }
  }, [selectedZekrId, decodedCategory, items, moveZekr, isCurrentSession]);
  const handleMoveDown = useCallback(() => {
    if (selectedZekrId && isCurrentSession(manageSessionRef.current)) {
      moveZekr(decodedCategory, selectedZekrId, 'down', items.map((z) => z.id));
    }
  }, [selectedZekrId, decodedCategory, items, moveZekr, isCurrentSession]);

  const handleSaveZekr = useCallback((data: { zekr: string; description: string; reference: string; count: number }) => {
    if (!isCurrentSession(editSessionRef.current)) return; // مسودة جلسة سابقة لا تُحفظ
    if (isAddMode) {
      addCustomZekr(decodedCategory, { ...data, search: decodedCategory });
    } else if (editingZekrData) {
      editZekr(editingZekrData.id, data);
      clearLastCounted({ id: editingZekrData.id }); // الهدف قد تغيّر
    }
  }, [isAddMode, editingZekrData, addCustomZekr, editZekr, decodedCategory, isCurrentSession, clearLastCounted]);

  const handleResetCategoryCustomizations = useCallback(() => {
    const session = manageSessionRef.current;
    categoryMenuRef.current?.close();
    const doReset = () => {
      if (!isCurrentSession(session)) return;
      resetCategoryCustomizations(decodedCategory);
      resetCategoryPreferences(decodedCategory);
      clearAnchor(decodedCategory);
      clearLastCounted({ category: decodedCategory });
    };
    if (Platform.OS === 'web') {
      if (window.confirm('هل تريد استعادة الوضع الافتراضي لهذه الفئة؟')) doReset();
    } else {
      Alert.alert('استعادة الوضع الافتراضي',
        'هل تريد استعادة الوضع الافتراضي لهذه الفئة؟ سيتم حذف جميع التعديلات والإضافات وترتيب الأذكار وحجم الخط المخصص لهذه الفئة.',
        [{ text: 'إلغاء', style: 'cancel' }, { text: 'استعادة', style: 'destructive', onPress: doReset }]);
    }
  }, [decodedCategory, resetCategoryCustomizations, resetCategoryPreferences, isCurrentSession, clearAnchor, clearLastCounted]);

  const openAdd = useCallback(() => {
    editSessionRef.current = getOwnerSession();
    categoryMenuRef.current?.close();
    setIsAddMode(true);
    setSelectedZekrId(null);
    setEditModalVisible(true);
  }, []);

  const defaultActive = selectedZekrId !== null && localFontOverrides[selectedZekrId] === undefined;

  const editModal = (
    <ZekrEditModal
      visible={editModalVisible}
      editMode={!isAddMode}
      initialData={isAddMode ? undefined : (editingZekrData ?? undefined)}
      onClose={() => { setEditModalVisible(false); if (!isAddMode) setEditingZekrData(null); }}
      onSave={handleSaveZekr}
    />
  );

  const categoryMenu = (
    <BottomSheet
      ref={categoryMenuRef}
      index={-1}
      snapPoints={snapPoints}
      enablePanDownToClose
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.sheetIndicator}
    >
      <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
        <Text style={styles.sheetTitle}>إجراءات الفئة</Text>
        <SheetRow icon="add-circle-outline" label="إضافة ذكر جديد" onPress={openAdd} />
        <SheetRow icon="refresh-outline" label="استعادة الافتراضي للفئة" onPress={handleResetCategoryCustomizations} danger />
      </BottomSheetScrollView>
    </BottomSheet>
  );

  if (!decodedCategory || items.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ProgressHeader title={decodedCategory} completed={0} total={0} mode={mode} onOpenModes={openModes} onOpenMenu={openCategoryMenu} onBack={goBack} registerModeButtonRef={registerModeButtonRef} />
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>لا توجد أذكار هنا بعد</Text>
          <Pressable style={styles.homeButton} onPress={openAdd} accessibilityRole="button">
            <Text style={styles.homeButtonText}>إضافة ذكر جديد</Text>
          </Pressable>
          <Pressable style={styles.homeButton} onPress={goHome} accessibilityRole="button">
            <Text style={styles.homeButtonText}>العودة إلى الرئيسية</Text>
          </Pressable>
        </View>
        {editModal}
        <ViewModeSheet visible={modeSheetVisible} mode={mode} onSelect={onSelectMode} onClose={closeModes} />
        {categoryMenu}
      </SafeAreaView>
    );
  }

  // لقطة مرساة عند الدخول/التبديل فقط، لا اشتراك حي أثناء القراءة.
  const anchorSnapshot = useReaderStore.getState().anchorByCategory[decodedCategory];
  // نسبة أمس لا تُطبق اليوم ولو بدأ الورد بنفس الذكر الطويل.
  const initialRatio = initialRatioForAnchor(
    anchorSnapshot, activeItem?.id, localDayString(new Date()));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <HeaderWithProgress
        title={decodedCategory}
        items={items}
        mode={mode}
        onOpenModes={openModes}
        onOpenMenu={openCategoryMenu}
        onBack={goBack}
        registerModeButtonRef={registerModeButtonRef}
      />
      {/* جسم القارئ وبطاقة الإتمام في حاوية نسبية: البطاقة تراكب فوق
          الجسم لا عنصر في التدفق، فلا تقلّص القارئ لحظة الإكمال ولا
          تغيّر ارتفاع منفذ السبحة فتقلب فرعها محميًا/كاملًا. */}
      <View style={styles.bodyWrap}>
      <View style={styles.body}>
        {mode === 'safha' && (
          <PageMode
            key={`page-${readerGeneration}`}
            items={items}
            category={decodedCategory}
            activeIndex={clampIndex(activeIndex, items.length)}
            activeId={activeItem?.id ?? null}
            sessionGeneration={readerGeneration}
            scrollSignal={scrollSignal}
            scrollAnimated={scrollAnimated}
            localFontOverrides={localFontOverrides}
            highlightedId={highlightIndex >= 0 && highlightClearedFor !== initKey ? items[highlightIndex]!.id : null}
            onManage={handleManage}
            onVisibleId={onVisibleId}
            registerFocusRef={registerFocusRef}
          />
        )}
        {mode === 'mihrab' && activeItem && (
          <FocusMode
            key={`${readerGeneration}-${activeItem.id}`}
            item={activeItem}
            category={decodedCategory}
            localFontSize={localFontOverrides[activeItem.id]}
            initialRatio={initialRatio}
            onManage={handleManage}
            sessionGeneration={readerGeneration}
            onScrollRatio={onScrollRatio}
            registerFocusRef={registerFocusRef}
          />
        )}
        {mode === 'sabha' && activeItem && (
          <TasbihMode
            key={`${readerGeneration}-${activeItem.id}`}
            item={activeItem}
            category={decodedCategory}
            localFontSize={localFontOverrides[activeItem.id]}
            initialRatio={initialRatio}
            onManage={handleManage}
            sessionGeneration={readerGeneration}
            onScrollRatio={onScrollRatio}
            registerFocusRef={registerFocusRef}
          />
        )}
      </View>
      {completionVisible && allCompleted && (
        <View style={styles.completionOverlay}>
          <CompletionCard
            items={items}
            category={decodedCategory}
            onHome={goHome}
            onReview={() => setCompletionVisible(false)}
          />
        </View>
      )}
      </View>
      <DockWithUndo
        items={items}
        category={decodedCategory}
        index={clampIndex(activeIndex, items.length)}
        total={items.length}
        allCompleted={allCompleted}
        onPrev={onPrev}
        onNext={onNext}
      />
      {editModal}
      <ViewModeSheet visible={modeSheetVisible} mode={mode} onSelect={onSelectMode} onClose={closeModes} />
      {categoryMenu}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={styles.sheetBackground}
        handleIndicatorStyle={styles.sheetIndicator}
        onClose={() => { setSelectedZekrId(null); setShowFontPicker(false); }}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
          <Text style={styles.sheetTitle}>إدارة الذكر</Text>
          <SheetRow icon="share-social-outline" label="مشاركة الذكر" onPress={handleShare} />
          <SheetRow icon="arrow-up-outline" label="نقل للأعلى" onPress={handleMoveUp} />
          <SheetRow icon="arrow-down-outline" label="نقل للأسفل" onPress={handleMoveDown} />
          <SheetRow icon="create-outline" label="تعديل الذكر" onPress={handleEdit} />
          <SheetRow icon="text-outline" label="حجم الخط لهذا الذكر" onPress={() => setShowFontPicker((v) => !v)} />
          {showFontPicker && selectedZekrId && (
            <View style={styles.fontPillRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="استعادة حجم الخط الافتراضي لهذا الذكر"
                accessibilityState={{ selected: defaultActive }}
                onPress={() => { if (isCurrentSession(manageSessionRef.current)) clearLocalFontSize(selectedZekrId); }}
                style={[styles.fontPill, defaultActive && styles.fontPillActive]}
              >
                <Text style={[styles.fontPillText, defaultActive && styles.fontPillTextActive]}>افتراضي</Text>
              </Pressable>
              {FONT_SIZES.map((size) => {
                const active = !defaultActive && localFontOverrides[selectedZekrId] === size;
                return (
                  <Pressable
                    key={size}
                    onPress={() => { if (isCurrentSession(manageSessionRef.current)) setLocalFontSize(selectedZekrId, size); }}
                    style={[styles.fontPill, active && styles.fontPillActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`حجم الخط ${toArabicDigits(size)}`}
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.fontPillText, active && styles.fontPillTextActive]}>{toArabicDigits(size)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <SheetRow icon="trash-outline" label="حذف الذكر" onPress={handleDelete} danger />
        </BottomSheetScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
};

// الرأس يشترك وحده في عدد المكتملات؛ العدّة لا تعيد رسم الشاشة.
const HeaderWithProgress = React.memo(({ title, items, mode, onOpenModes, onOpenMenu, onBack, registerModeButtonRef }: {
  title: string;
  items: ReaderItem[];
  mode: ReaderMode;
  onOpenModes: () => void;
  onOpenMenu: () => void;
  onBack: () => void;
  registerModeButtonRef?: (node: unknown) => void;
}) => {
  const completed = useTasbeehStore((s) =>
    items.filter((z) => (s.dailyProgress[z.id] ?? 0) >= targetOf(z.count)).length);
  return (
    <ProgressHeader
      title={title}
      completed={completed}
      total={items.length}
      mode={mode}
      onOpenModes={onOpenModes}
      onOpenMenu={onOpenMenu}
      onBack={onBack}
      registerModeButtonRef={registerModeButtonRef}
    />
  );
});
HeaderWithProgress.displayName = 'HeaderWithProgress';

// Dock يشترك وحده في إيصال التراجع؛ الاستهلاك مرة واحدة ولو تكرر النداء القديم.
const DockWithUndo = React.memo(({ items, category, index, total, allCompleted, onPrev, onNext }: {
  items: ReaderItem[];
  category: string;
  index: number;
  total: number;
  allCompleted: boolean;
  onPrev: () => void;
  onNext: () => void;
}) => {
  const lastCounted = useReaderStore((s) => s.lastCounted);
  const dockGeneration = useReaderStore((s) => readerGenerationOf(s.ownerGeneration, s.readerEpoch));
  const receiptCount = useTasbeehStore((s) =>
    lastCounted ? (s.dailyProgress[lastCounted.id] ?? 0) : 0);
  const consumeLastCounted = useReaderStore((s) => s.consumeLastCounted);
  const decrementCount = useTasbeehStore((s) => s.decrementCount);

  const receiptItem = lastCounted ? items.find((z) => z.id === lastCounted.id) : undefined;
  // مفعّل فقط إن صلح الآن: نفس الفئة والجيل واليوم والهدف، والعدّ الحالي
  // يساوي countAfter (عدّ بمسار آخر يُطفئ الزر بدل نقرة ميتة صامتة).
  // بعد إتمام الورد لا يبقى تراجع الـDock حيًّا بلا معنى يخاطر بلمسة
  // خاطئة؛ التراجع المقصود داخل بطاقة لحظة الإتمام نفسها.
  const canUndo = !allCompleted && canUndoReceipt(lastCounted, {
    category,
    generation: dockGeneration,
    owner: getOwnerSession().owner,
    day: localDayString(new Date()),
    currentTarget: receiptItem ? targetOf(receiptItem.count) : null,
    currentCount: receiptCount,
  });

  const onUndo = useCallback(() => {
    if (!lastCounted) return;
    const item = items.find((z) => z.id === lastCounted.id);
    const receipt = consumeLastCounted(lastCounted.operationId, {
      currentTarget: item ? targetOf(item.count) : null,
      currentCount: useTasbeehStore.getState().dailyProgress[lastCounted.id] ?? 0,
    });
    if (!receipt) return;
    const result = decrementCount(receipt.id, receipt.target);
    if (result.accepted) announce('تم التراجع عن آخر عدّة');
  }, [lastCounted, items, consumeLastCounted, decrementCount]);

  return (
    <ReaderDock
      index={index}
      total={total}
      allCompleted={allCompleted}
      canUndo={canUndo}
      onPrev={onPrev}
      onNext={onNext}
      onUndo={onUndo}
    />
  );
});
DockWithUndo.displayName = 'DockWithUndo';

// بطاقة لحظة الإتمام: تقبّل الله + مخرج واضح (رئيسية/مراجعة) + تراجع
// مقصود عن آخر عدّة. تشترك وحدها في إيصال التراجع كالـDock.
const CompletionCard = React.memo(({ items, category, onHome, onReview }: {
  items: ReaderItem[];
  category: string;
  onHome: () => void;
  onReview: () => void;
}) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const lastCounted = useReaderStore((s) => s.lastCounted);
  const dockGeneration = useReaderStore((s) => readerGenerationOf(s.ownerGeneration, s.readerEpoch));
  const receiptCount = useTasbeehStore((s) =>
    lastCounted ? (s.dailyProgress[lastCounted.id] ?? 0) : 0);
  const consumeLastCounted = useReaderStore((s) => s.consumeLastCounted);
  const decrementCount = useTasbeehStore((s) => s.decrementCount);
  const receiptItem = lastCounted ? items.find((z) => z.id === lastCounted.id) : undefined;
  const canUndo = canUndoReceipt(lastCounted, {
    category,
    generation: dockGeneration,
    owner: getOwnerSession().owner,
    day: localDayString(new Date()),
    currentTarget: receiptItem ? targetOf(receiptItem.count) : null,
    currentCount: receiptCount,
  });
  const onUndo = useCallback(() => {
    if (!lastCounted) return;
    const item = items.find((z) => z.id === lastCounted.id);
    const receipt = consumeLastCounted(lastCounted.operationId, {
      currentTarget: item ? targetOf(item.count) : null,
      currentCount: useTasbeehStore.getState().dailyProgress[lastCounted.id] ?? 0,
    });
    if (!receipt) return;
    const result = decrementCount(receipt.id, receipt.target);
    if (result.accepted) announce('تم التراجع عن آخر عدّة');
  }, [lastCounted, items, consumeLastCounted, decrementCount]);
  const nextLine = category === 'أذكار الصباح'
    ? 'ورد المساء بعده بإذن الله.'
    : category === 'أذكار المساء'
      ? 'ورد النوم بعده بإذن الله.'
      : category === 'أذكار النوم'
        ? 'تصبح على خير.'
        : null;
  return (
    <View style={styles.completionCard} accessibilityRole="summary">
      <Text style={styles.completionTitle}>تقبّل الله منك</Text>
      <Text style={styles.completionText}>
        أتممت {category} — {toArabicDigits(items.length)} من {toArabicDigits(items.length)}.
        {nextLine ? ` ${nextLine}` : ''}
      </Text>
      <View style={styles.completionActions}>
        <Pressable
          onPress={onHome}
          style={({ pressed }) => [styles.completionHomeBtn, pressed && { opacity: 0.88 }]}
          accessibilityRole="button"
          accessibilityLabel="العودة إلى الرئيسية"
        >
          <Ionicons accessible={false} name="home-outline" size={20} color={colors.onAccent} />
          <Text style={styles.completionHomeText}>الرئيسية</Text>
        </Pressable>
        <Pressable
          onPress={onReview}
          style={({ pressed }) => [styles.completionReviewBtn, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel="مراجعة الورد المكتمل"
        >
          <Text style={styles.completionReviewText}>مراجعة الورد</Text>
        </Pressable>
        {canUndo && (
          <Pressable
            onPress={onUndo}
            style={({ pressed }) => [styles.completionUndoBtn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="تراجع عن آخر عدّة"
          >
            <Ionicons accessible={false} name="arrow-undo-outline" size={18} color={colors.textSecondary} />
            <Text style={styles.completionUndoText}>تراجع</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});
CompletionCard.displayName = 'CompletionCard';

interface SheetRowProps { icon: string; label: string; onPress: () => void; danger?: boolean }
const SheetRow: React.FC<SheetRowProps> = ({ icon, label, onPress, danger }) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.neutralSurfacePressed }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons accessible={false} name={icon as never} size={22}
        color={danger ? colors.dangerText : colors.textSecondary} style={styles.sheetRowIcon} />
      <Text style={[styles.sheetRowLabel, danger && { color: colors.dangerText }]}>{label}</Text>
    </Pressable>
  );
};

export default AthkarScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  bodyWrap: { flex: 1, position: 'relative' },
  body: { flex: 1 },
  completionOverlay: {
    position: 'absolute', start: spacing.lg, end: spacing.lg, bottom: spacing.sm,
    zIndex: 10, elevation: 6,
  },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg },
  emptyText: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    color: colors.textSecondary, textAlign: 'center',
  },
  homeButton: {
    minHeight: 48, justifyContent: 'center', marginTop: spacing.lg,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    backgroundColor: colors.primary, borderRadius: radius.md,
  },
  homeButtonText: { color: colors.onAccent, fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base },
  completionCard: {
    padding: spacing.md,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.secondaryBorder,
    // بطاقة عائمة فوق نص الذكر: خلفية معتمة لا secondarySurface شبه
    // الشفافة في الداكن (rgba 0.12) التي كان النص خلفها يُقرأ من خلالها.
    backgroundColor: colors.dialogBackground,
  },
  completionTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.xl,
    color: colors.textPrimary, textAlign: 'center',
  },
  completionText: {
    fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xs,
  },
  completionActions: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
    gap: spacing.sm, marginTop: spacing.md,
  },
  completionHomeBtn: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: colors.primary,
  },
  completionHomeText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.onAccent },
  completionReviewBtn: {
    minHeight: 52, justifyContent: 'center', paddingHorizontal: spacing.lg,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary,
  },
  completionReviewText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.primary },
  completionUndoBtn: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.md, borderRadius: radius.md,
  },
  completionUndoText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textSecondary },
  sheetBackground: {
    backgroundColor: colors.sheetBackground, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    borderWidth: 1, borderColor: colors.neutralBorder,
  },
  sheetIndicator: { backgroundColor: colors.textSecondary, width: 40 },
  sheetContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  sheetTitle: {
    fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.lg, color: colors.textPrimary,
    textAlign: 'auto', paddingVertical: spacing.md, borderBottomWidth: 1,
    borderBottomColor: colors.neutralDivider, marginBottom: spacing.sm,
  },
  sheetRow: {
    flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: spacing.xs,
    borderBottomWidth: 1, borderBottomColor: colors.neutralDividerSoft,
    paddingHorizontal: spacing.sm, borderRadius: radius.sm,
  },
  sheetRowIcon: { marginEnd: spacing.md, flexShrink: 0 },
  sheetRowLabel: {
    flex: 1,
    minWidth: 0, fontFamily: typography.fonts.ui, fontSize: typography.sizes.base,
    color: colors.textPrimary, textAlign: 'auto',
  },
  fontPillRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  fontPill: {
    minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full,
    borderWidth: 1, borderColor: colors.neutralBorderStrong, backgroundColor: colors.surface,
  },
  fontPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  fontPillText: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.sm, color: colors.textSecondary },
  fontPillTextActive: { color: colors.onAccent },
});
