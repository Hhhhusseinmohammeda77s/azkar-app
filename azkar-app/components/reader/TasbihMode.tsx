// components/reader/TasbihMode.tsx — «السُّبحة»: لمس كامل للقصير، حماية تلقائية للطويل
// الحماية تقيس كامل المحتوى المعروض (نص+وصف+مرجع+عداد+تلميح+فجوات) في الفرعين،
// ولا لمس كامل قبل اكتمال القياس، وتُعاد عند تغيير الخط/الدوران/المحتوى.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, StyleSheet, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import {
  formatCountArabic, isKnownCount, offsetFromScrollRatio, sabhaMeasureKey, scrollRatioFromOffset,
  shouldUseProtectedReading, targetOf, toArabicDigits,
} from '@/utils/readerMode';
import { useSettingsStore } from '@/store/useSettingsStore';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DhikrText } from './DhikrText';
import { useCountAction } from './useCountAction';
import type { ReaderItem } from './PageMode';

interface Props {
  item: ReaderItem;
  category: string;
  localFontSize?: number;
  initialRatio: number;
  onManage: (id: string) => void;
  sessionGeneration: number;
  onScrollRatio: (id: string, ratio: number, generation: number) => void;
  registerFocusRef?: (id: string, node: unknown) => void;
}

export const TasbihMode = React.memo(({ item, category, localFontSize, initialRatio, onManage, sessionGeneration, onScrollRatio, registerFocusRef }: Props) => {
  const { colors, createStyles, fontScale, reduceMotion } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const currentCount = useTasbeehStore((s) => s.dailyProgress[item.id] ?? 0);
  const isFavorited = usePreferenceStore((s) => s.favorites.includes(item.id));
  const toggleFavorite = usePreferenceStore((s) => s.toggleFavorite);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // عرض/ارتفاع ضيّق (٣٢٠dp): دائرة وفجوات أدمج كي لا تختبئ الدائرة
  // خلف زر العدّ ولا يختفي التلميح أسفل منطقة التمرير.
  const compact = windowWidth <= 340 || windowHeight <= 640;
  const globalFontSize = useSettingsStore((st) => st.athkarFontSize);
  // قياس مربوط بمفتاحه: تغيّر عرض/خط/ذكر/جيل يُبطله في الرسم نفسه قبل
  // وصول onLayout الجديد، فلا سطح كامل لحظة بقياس قديم.
  const measureKey = sabhaMeasureKey({
    itemId: item.id,
    sessionGeneration,
    width: windowWidth,
    fontScale,
    globalFontSize,
    localFontSize,
    contentSignature: item.zekr.length + (item.description?.length ?? 0) + (item.reference?.length ?? 0),
  });
  const viewportKey = `${item.id}|${sessionGeneration}|${Math.round(windowWidth)}`;
  const [contentMeasure, setContentMeasure] = useState<{ key: string; height: number }>({ key: '', height: 0 });
  const [viewportMeasure, setViewportMeasure] = useState<{ key: string; height: number }>({ key: '', height: 0 });
  const contentHeight = contentMeasure.key === measureKey ? contentMeasure.height : 0;
  const viewportHeight = viewportMeasure.key === viewportKey ? viewportMeasure.height : 0;
  const target = targetOf(item.count);
  const known = isKnownCount(item.count);
  const isCompleted = currentCount >= target;
  const onCount = useCountAction(item.id, category, item.count, false);

  const protectedReading = shouldUseProtectedReading({
    count: item.count,
    textLength: item.zekr.length,
    // المحتوى المقاس بلا التلميح (يُعرض ثابتًا خارج التمرير في المحمي
    // وأسفل العمود في الكامل): +48 صف الإجراءات +56 فجوة التلميح وارتفاعه
    // المحجوز، فيبقى قرار الفرع ثابتًا أيًّا كان الفرع المعروض الآن.
    contentHeight: contentHeight > 0 ? contentHeight + 48 + 56 : 0,
    viewportHeight,
    fontScale,
  });
  const fullSurface = !protectedReading;
  const ratio = target > 0 ? Math.min(1, currentCount / target) : 0;
  const fill = useSharedValue(ratio);
  useEffect(() => {
    fill.value = reduceMotion ? ratio : withTiming(ratio, { duration: 220 });
  }, [ratio, reduceMotion, fill]);
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: fill.value }] }));

  // ─── مرساة الفرع المحمي: استعادة بلا كتابة، وتبليغ عند انتهاء التمرير ───
  const scrollRef = useRef<ScrollView>(null);
  const dims = useRef({ content: 0, layout: 0 });
  const appliedFor = useRef<string | null>(null);
  const restoring = useRef(false);
  const restoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScrolled = useRef(false);
  const ratioDirty = useRef(false);
  const lastRatio = useRef(initialRatio);
  const reportedRatio = useRef(initialRatio);
  const pendingRatio = useRef(initialRatio);
  // هوية آخر ذكر/جيل فعلياً: تنظيف المغادرة لا يكتب باسم أول تركيب.
  const identityRef = useRef({ id: item.id, generation: sessionGeneration, onScrollRatio });
  identityRef.current = { id: item.id, generation: sessionGeneration, onScrollRatio };
  const prevIdentityRef = useRef<{ id: string; generation: number } | null>(null);
  const prevFullSurfaceRef = useRef<boolean | null>(null);

  const clearRestoreTimer = useCallback(() => {
    if (restoreTimer.current) clearTimeout(restoreTimer.current);
    restoreTimer.current = null;
  }, []);

  const flushRatio = useCallback((id: string, generation: number) => {
    if (!ratioDirty.current) return;
    if (Math.abs(lastRatio.current - reportedRatio.current) < 0.005) { ratioDirty.current = false; return; }
    reportedRatio.current = lastRatio.current;
    ratioDirty.current = false;
    identityRef.current.onScrollRatio(id, lastRatio.current, generation);
  }, []);

  const applyRatio = useCallback(() => {
    if (appliedFor.current === item.id || userScrolled.current) return;
    const { content, layout } = dims.current;
    if (content <= 0 || layout <= 0) return;
    appliedFor.current = item.id;
    const y = offsetFromScrollRatio(pendingRatio.current, content, layout);
    restoring.current = true;
    scrollRef.current?.scrollTo({ y, animated: false });
    clearRestoreTimer();
    // كتم استعادة مخزّن يُلغى عند التفكيك/تبديل ذكر/جلسة/سحب/وصول/انقلاب فرع.
    restoreTimer.current = setTimeout(() => {
      restoreTimer.current = null;
      restoring.current = false;
    }, 600);
  }, [item.id, clearRestoreTimer]);

  // تبديل مالك/ذكر على نفس المكوّن: ثبّت موضع السابق بهويته ثم صفّر.
  // لا setContentHeight(0) هنا: المفتاح يصفّر، والتصفير بعد onLayout
  // قد يعلّق السبحة محمية إن وصل القياس قبل الأثر على Android.
  useEffect(() => {
    const prev = prevIdentityRef.current;
    prevIdentityRef.current = { id: item.id, generation: sessionGeneration };
    if (!prev || (prev.id === item.id && prev.generation === sessionGeneration)) return;
    clearRestoreTimer();
    flushRatio(prev.id, prev.generation);
    appliedFor.current = null;
    restoring.current = false;
    userScrolled.current = false;
    ratioDirty.current = false;
    dims.current = { content: 0, layout: 0 };
    pendingRatio.current = initialRatio;
    lastRatio.current = initialRatio;
    reportedRatio.current = initialRatio;
    prevFullSurfaceRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, sessionGeneration]);

  // انقلاب الفرع محمي→كامل→محمي يستعيد النسبة: عند الذهاب للكامل تُحفظ
  // آخر نسبة وتُصفَّر أعلام التطبيق، فعودة المحمي تطبّقها لا نسبة الدخول.
  useEffect(() => {
    const prev = prevFullSurfaceRef.current;
    prevFullSurfaceRef.current = fullSurface;
    if (prev === null || prev === fullSurface) return;
    clearRestoreTimer();
    restoring.current = false;
    appliedFor.current = null;
    userScrolled.current = false;
    dims.current = { content: 0, layout: 0 };
    if (fullSurface) pendingRatio.current = lastRatio.current;
  }, [fullSurface, clearRestoreTimer]);

  useEffect(() => () => {
    clearRestoreTimer();
    const identity = identityRef.current;
    flushRatio(identity.id, identity.generation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reportRatio = useCallback(() => {
    const identity = identityRef.current;
    flushRatio(identity.id, identity.generation);
  }, [flushRatio]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    dims.current = { content: contentSize.height, layout: layoutMeasurement.height };
    if (restoring.current) {
      const targetY = offsetFromScrollRatio(pendingRatio.current, contentSize.height, layoutMeasurement.height);
      if (Math.abs(contentOffset.y - targetY) <= 2) {
        restoring.current = false;
        clearRestoreTimer();
      }
      return;
    }
    if (!userScrolled.current) return;
    lastRatio.current = scrollRatioFromOffset(contentOffset.y, contentSize.height, layoutMeasurement.height);
    pendingRatio.current = lastRatio.current;
    ratioDirty.current = true;
  }, [clearRestoreTimer]);

  const onContentLayout = useCallback((height: number) => {
    setContentMeasure((current) =>
      current.key === measureKey && Math.abs(current.height - height) < 1
        ? current : { key: measureKey, height });
  }, [measureKey]);
  const onViewportLayout = useCallback((height: number) => {
    setViewportMeasure((current) =>
      current.key === viewportKey && Math.abs(current.height - height) < 1
        ? current : { key: viewportKey, height });
  }, [viewportKey]);

  const bigCount = (
    <View style={[styles.bigCountBlock, compact && styles.bigCountBlockCompact]}>
      <Text style={styles.bigCountLabel} maxFontSizeMultiplier={1.3}>
        {isCompleted && known ? 'اكتمل' : 'العدّ الحالي'}
      </Text>
      <Text
        style={[styles.bigCount, compact && styles.bigCountCompact, isCompleted && (known ? styles.bigCountDone : styles.bigCountDoneWord), { color: isCompleted ? colors.secondary : colors.primary }]}
        maxFontSizeMultiplier={1.25}
        accessibilityLiveRegion="polite"
        accessibilityLabel={isCompleted
          ? `ذكر مكتمل، ${formatCountArabic(currentCount, target, known)}`
          : formatCountArabic(currentCount, target, known)}
      >
        {known ? toArabicDigits(currentCount) : isCompleted ? 'مكتمل' : '—'}
      </Text>
      {/* سطر الهدف محجوز دائماً: اختفاؤه عند الإكمال كان يقصّر المحتوى
          فيقلب الفرع محمياً/كاملاً تحت إصبع المستخدم لحظة الإكمال. */}
      <Text
        style={[styles.bigTarget, compact && styles.bigTargetCompact]}
        maxFontSizeMultiplier={1.25}
      >
        {/* سطر الهدف ثابت الصيغة قبل الإكمال وبعده: «— مكتمل» كانت
            تلتف سطرًا ثانيًا فتطيل الدائرة لحظة الإكمال */}
        {known ? `من ${toArabicDigits(target)}` : 'العدد غير محدد'}
      </Text>
    </View>
  );

  const actionsRow = (
    <View style={styles.actionsRow}>
      <Pressable
        onPress={() => toggleFavorite(item.id)}
        style={styles.iconBtn}
        accessibilityRole="button"
        accessibilityLabel={isFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
        accessibilityState={{ selected: isFavorited }}
      >
        <Ionicons accessible={false} name={isFavorited ? 'star' : 'star-outline'} size={20} color={isFavorited ? colors.secondary : colors.textSecondary} />
      </Pressable>
      <Pressable onPress={() => onManage(item.id)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="إدارة الذكر">
        <Ionicons accessible={false} name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
      </Pressable>
    </View>
  );

  const contentColumn = (
    <View
      style={[styles.contentColumn, compact && styles.contentColumnCompact]}
      onLayout={(e) => onContentLayout(e.nativeEvent.layout.height)}
    >
      <DhikrText
        zekr={item.zekr}
        description={item.description}
        reference={item.reference}
        localFontSize={localFontSize}
        centered
        selectable={!fullSurface}
      />
      {bigCount}
    </View>
  );

  // تلميح محجوز الارتفاع بسطرين خارج عمود القياس: في المحمي شريط ثابت
  // فوق زر العدّ (مرئي دائمًا عند ٣٢٠dp، لا أسفل التمرير)، وفي الكامل
  // أسفل العمود. ارتفاعه محسوب في قرار الفرع أعلاه فلا تذبذب.
  const hintText = (hint: string) => (
    <Text style={[styles.hint, compact && styles.hintCompact]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{hint}</Text>
  );

  if (!fullSurface) {
    // قراءة النص الطويل: تمرير حر + زر عدّ صريح برقم ظاهر، لا عدّ بلمس النص.
    // القياس مستمر هنا أيضاً، فتصغير الخط/الدوران يعيد السطح الكامل إن اتسع.
    return (
      <View style={[styles.wrap, compact && styles.wrapCompact]} onLayout={(e) => onViewportLayout(e.nativeEvent.layout.height)}>
        {actionsRow}
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, compact && styles.scrollContentCompact]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={100}
          onScrollBeginDrag={() => { userScrolled.current = true; restoring.current = false; clearRestoreTimer(); }}
          onScrollEndDrag={reportRatio}
          onMomentumScrollEnd={reportRatio}
          onLayout={(e) => { dims.current.layout = e.nativeEvent.layout.height; applyRatio(); }}
          onContentSizeChange={(_w, h) => { dims.current.content = h; applyRatio(); }}
        >
          <View style={styles.scrollCenterWrap}>{contentColumn}</View>
        </ScrollView>
        <View style={styles.hintStrip}>
          {hintText('نص طويل: مرّر لقراءته، والعدّ من الزر بالأسفل')}
        </View>
        <Pressable
          ref={(node) => registerFocusRef?.(item.id, node)}
          onPress={onCount}
          disabled={isCompleted}
          style={({ pressed }) => [styles.countBar, compact && styles.countBarCompact, isCompleted && styles.countBarDone, pressed && !isCompleted && { opacity: 0.88 }]}
          accessibilityRole="button"
          accessibilityLabel={isCompleted
            ? `ذكر مكتمل، ${formatCountArabic(currentCount, target, known)}`
            : `عدّ الذكر، ${formatCountArabic(currentCount, target, known)}`}
          accessibilityState={{ disabled: isCompleted }}
        >
          <Text
            style={[styles.countBarText, { color: isCompleted ? colors.secondary : colors.onAccent }]}
            maxFontSizeMultiplier={1.3}
          >
            {isCompleted
              ? (known ? `اكتمل — ${formatCountArabic(currentCount, target, known)}` : 'اكتمل — التالي من الأسفل')
              : known
                ? `اضغط للعدّ · ${formatCountArabic(currentCount, target, known)}`
                : 'اضغط للعدّ'}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]} onLayout={(e) => onViewportLayout(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.fill, fillStyle]} pointerEvents="none" />
      {/* ترتيب TalkBack: النص والوصف والمرجع والعداد أولاً، سطح العدّ أخيراً.
          السطح خلفي هندسياً (zIndex) والنص فوقه بلا لمس، وأزرار الإدارة فوق السطح. */}
      <View style={styles.surface} pointerEvents="none">
        {contentColumn}
        {hintText(isCompleted ? 'مكتمل' : 'المس الشاشة للعدّ')}
      </View>
      <Pressable
        ref={(node) => registerFocusRef?.(item.id, node)}
        onPress={onCount}
        disabled={isCompleted}
        style={styles.surfaceTouch}
        accessibilityRole="button"
        accessibilityLabel={isCompleted
          ? `ذكر مكتمل، ${formatCountArabic(currentCount, target, known)}`
          : `عدّ الذكر، ${formatCountArabic(currentCount, target, known)}`}
        accessibilityHint="يزيد العداد بمقدار واحد"
        accessibilityState={{ disabled: isCompleted }}
      />
      <View style={styles.actionsOverlay}>{actionsRow}</View>
    </View>
  );
});
TasbihMode.displayName = 'TasbihMode';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: spacing.lg, position: 'relative', overflow: 'hidden' },
  wrapCompact: { paddingHorizontal: spacing.md },
  fill: {
    position: 'absolute', start: 0, end: 0, bottom: 0, top: 0, transformOrigin: 'bottom',
    backgroundColor: colors.primarySurfaceSoft,
  },
  // هامشا الحافة لإيماءة رجوع النظام؛ التلميح لا يدّعي «أي مكان» حرفياً.
  surfaceTouch: { position: 'absolute', top: 48, bottom: 0, start: 24, end: 24, zIndex: 0 },
  surface: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 1, paddingTop: 48, gap: spacing.md },
  actionsOverlay: { position: 'absolute', top: 0, start: spacing.lg, end: spacing.lg, zIndex: 2 },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  contentColumn: { alignItems: 'center', gap: spacing.md, alignSelf: 'stretch' },
  contentColumnCompact: { gap: spacing.sm },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'flex-start', paddingVertical: spacing.lg },
  // يوسّط المحتوى إن اتسع، وإن طال تمدد معه فبدأ من الأعلى — فلا يفيض
  // النصف السفلي (الدائرة) خلف زر العدّ كما كان مع justifyContent:center
  // على حاوية التمرير نفسها عند ٣٢٠dp.
  scrollCenterWrap: { flexGrow: 1, justifyContent: 'center' },
  scrollContentCompact: { paddingVertical: spacing.sm },
  bigCountBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 112,
    minHeight: 112,
    borderRadius: 56,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySurfaceSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bigCountBlockCompact: {
    minWidth: 96,
    minHeight: 96,
    borderRadius: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  bigCountLabel: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  bigCount: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 52,
    // ارتفاع صندوق ثابت: رقم مكتمل/كلمة «مكتمل» لا يقلّصان الدائرة
    height: 72,
    textAlignVertical: 'center',
    // غليف ٠/١ المشرقي صغير بطبيعته؛ الحجم الكبير والدائرة يجعلانه مقروءاً لا مقصوصاً.
    lineHeight: 64,
    includeFontPadding: true,
    paddingVertical: spacing.xs,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  bigCountCompact: { fontSize: 40, lineHeight: 48, paddingVertical: 0, height: 48 },
  // الرقم المكتمل بنفس حجم الرقم الجاري: تصغيره كان ينكمش بالدائرة
  // لحظة الإكمال وقد يقلب فرع الحماية قرب العتبة.
  bigCountDone: {},
  bigCountDoneWord: { fontSize: 28, lineHeight: 36 },
  bigTarget: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: 24,
    color: colors.textSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  bigTargetCompact: { fontSize: typography.sizes.sm, lineHeight: 20 },
  hint: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, lineHeight: 20, minHeight: 40, color: colors.textSecondary, textAlign: 'center' },
  hintCompact: { fontSize: 13 },
  hintStrip: { alignItems: 'center', justifyContent: 'center', paddingTop: spacing.xs },
  countBar: {
    minHeight: 60, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md,
    backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.sm,
  },
  countBarDone: { backgroundColor: colors.secondarySurface, borderWidth: 1, borderColor: colors.secondaryBorder },
  countBarCompact: { minHeight: 52 },
  countBarText: { fontFamily: typography.fonts.uiBold, fontSize: 20, lineHeight: 28 },
});
