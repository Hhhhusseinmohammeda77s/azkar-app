// components/reader/PageMode.tsx — «الصفحة»: قائمة متصلة، النص لا يُعدّ بالضغط
// الذكر النشط من نقطة القراءة داخل البطاقة (بطاقة أطول من الشاشة تصبح نشطة)،
// واستعادة الموضع بطلب مؤجل بالمعرّف يلغي المحاولات القديمة ويكتم الانتقالي.
import React, { useCallback, useEffect, useRef } from 'react';
import { FlatList, Pressable, Text, View, StyleSheet, type ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import {
  MAX_PAGE_SCROLL_RETRIES, PAGE_LANDING_MAX_ATTEMPTS, PAGE_LANDING_STABLE_READINGS,
  VIEW_AREA_COVERAGE_THRESHOLD, isScrollOffsetStable,
  pageFallbackReadingId, pageLandingCorrection, pageReadingCardId, pageScrollOffsetForIndex,
  resolveDeferredScrollIndex, shouldRetryPageScroll, targetOf, toArabicDigits,
  type PageCardGeometry,
} from '@/utils/readerMode';
import type { ZekrWithProgress } from '@/types/athkar';
import { DhikrText } from './DhikrText';
import { CounterStrip } from './CounterStrip';

export type ReaderItem = Omit<ZekrWithProgress, 'currentCount' | 'isCompleted'>;

type PageStyles = ReturnType<typeof createStylesFn>;

interface CardProps {
  item: ReaderItem;
  index: number;
  category: string;
  localFontSize?: number;
  highlighted: boolean;
  styles: PageStyles;
  glassPanel: object;
  colors: Colors;
  onManage: (id: string) => void;
  onCardLayout: (id: string, top: number, height: number) => void;
  registerFocusRef?: (id: string, node: unknown) => void;
  registerCardNode: (id: string, node: unknown) => void;
}

// Selector دقيق: البطاقة تشترك في عدّها هي فقط، فلا تُرسم الشقيقات عند كل عدّة.
// الأنماط تُبنى مرة في القائمة وتُمرَّر، لا تُعاد إنشاؤها في كل بطاقة/رسم.
const PageCard = React.memo(({ item, index, category, localFontSize, highlighted, styles, glassPanel, colors, onManage, onCardLayout, registerFocusRef, registerCardNode }: CardProps) => {
  const currentCount = useTasbeehStore((s) => s.dailyProgress[item.id] ?? 0);
  const isFavorited = usePreferenceStore((s) => s.favorites.includes(item.id));
  const toggleFavorite = usePreferenceStore((s) => s.toggleFavorite);
  const isCompleted = currentCount >= targetOf(item.count);
  const position = toArabicDigits(index + 1);

  return (
    <View
      ref={(node) => registerCardNode(item.id, node)}
      style={[styles.card, glassPanel, highlighted && styles.highlighted, isCompleted && styles.completed]}
      onLayout={(e) => onCardLayout(item.id, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
    >
      <View style={styles.cardTop}>
        <Pressable
          onPress={() => toggleFavorite(item.id)}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={isFavorited ? `إزالة الذكر ${position} من المفضلة` : `إضافة الذكر ${position} للمفضلة`}
          accessibilityState={{ selected: isFavorited }}
        >
          <Ionicons accessible={false} name={isFavorited ? 'star' : 'star-outline'} size={20} color={isFavorited ? colors.secondary : colors.textSecondary} />
        </Pressable>
        <Pressable
          onPress={() => onManage(item.id)}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`إدارة الذكر ${position}`}
        >
          <Ionicons accessible={false} name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
      <View style={styles.textWrap}>
        <DhikrText
          zekr={item.zekr}
          description={item.description}
          reference={item.reference}
          localFontSize={localFontSize}
        />
      </View>
      <CounterStrip id={item.id} category={category} count={item.count} currentCount={currentCount} isCompleted={isCompleted} registerFocusRef={registerFocusRef} />
    </View>
  );
});
PageCard.displayName = 'PageCard';

interface Props {
  items: ReaderItem[];
  category: string;
  activeIndex: number;
  activeId: string | null;
  sessionGeneration: number;
  scrollSignal: number; // يتغير عند طلب تمرير صريح (التالي/السابق/تبديل وضع/دخول)
  scrollAnimated: boolean; // متحرك للتنقل الصريح فقط، فوري عند الدخول/التبديل
  localFontOverrides: Record<string, number>;
  highlightedId: string | null;
  onManage: (id: string) => void;
  onVisibleId: (id: string, generation: number) => void;
  registerFocusRef?: (id: string, node: unknown) => void;
}

// ثابت خارج المكوّن: لا يتجدد كل رسم (Invariant Violation في RN عند تجدده).
const VIEWABILITY_CONFIG = { viewAreaCoveragePercentThreshold: VIEW_AREA_COVERAGE_THRESHOLD };

interface PendingScroll { id: string; generation: number; attempts: number; arrivedOffset: number | null }

export const PageMode = React.memo(({ items, category, activeIndex, activeId, sessionGeneration, scrollSignal, scrollAnimated, localFontOverrides, highlightedId, onManage, onVisibleId, registerFocusRef }: Props) => {
  const { colors, glassStyles, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const listRef = useRef<FlatList<ReaderItem>>(null);
  const scrollOffset = useRef(0);
  const viewportHeight = useRef(0);
  const layouts = useRef(new Map<string, PageCardGeometry>());
  const generation = useRef(0);
  const pending = useRef<PendingScroll | null>(null);
  const settledId = useRef<string | null>(null);
  const settledOffset = useRef(0);
  const userDriving = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastReportedId = useRef<string | null>(null);
  const lastViewableIds = useRef<string[]>([]);
  const onVisibleRef = useRef(onVisibleId);
  onVisibleRef.current = onVisibleId;
  const sessionGenerationRef = useRef(sessionGeneration);
  sessionGenerationRef.current = sessionGeneration;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const highlightedIdRef = useRef(highlightedId);
  highlightedIdRef.current = highlightedId;
  // عقد بطاقات مرسومة فعلًا ومنفذ القائمة: قياس الهبوط من الرسم نفسه.
  const cardNodes = useRef(new Map<string, unknown>());
  const viewportNode = useRef<View | null>(null);
  const landing = useRef<{ id: string; generation: number; attempts: number; stable: number; lastOffset: number } | null>(null);
  const landingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const registerCardNode = useCallback((id: string, node: unknown) => {
    if (node) cardNodes.current.set(id, node);
    else cardNodes.current.delete(id);
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const report = useCallback((id: string) => {
    if (lastReportedId.current === id) return;
    lastReportedId.current = id;
    onVisibleRef.current(id, sessionGenerationRef.current);
  }, []);

  // خارج الاستعادة: النشط هو بطاقة نقطة القراءة من هندسة البطاقات
  // الفعلية، لا أول بطاقة مؤهلة للظهور. بعد وصول صريح يستقر الهدف
  // حتى يسحب المستخدم، فلا يرتد النشاط لمجاور عند نهاية القائمة.
  const reportReadingCard = useCallback(() => {
    if (pending.current) return;
    if (settledId.current && !userDriving.current) return;
    // قمم البطاقات تراكمية من ارتفاعاتها المقاسة بترتيب القائمة:
    // onLayout داخل خلية FlatList يعطي y نسبياً للخلية لا لمحتوى القائمة.
    const geometry: PageCardGeometry[] = [];
    let top = spacing.md; // paddingTop لقائمة المحتوى
    for (const item of itemsRef.current) {
      const measured = layouts.current.get(item.id);
      if (!measured) break; // قمة ما بعد بطاقة غير مقاسة غير معروفة
      geometry.push({ id: item.id, top, height: measured.height });
      top += measured.height + spacing.md; // marginBottom للبطاقة
    }
    const id = pageReadingCardId(geometry, scrollOffset.current, viewportHeight.current)
      // D1: هندسة منقطعة ببطاقة غير مقاسة بعد قفزة بعيدة لا تجمّد النشط؛
      // البطاقات الظاهرة فعلاً fallback حتى تُقاس الوسائط.
      ?? (geometry.length < itemsRef.current.length
        ? pageFallbackReadingId(lastViewableIds.current) : null);
    if (id) report(id);
  }, [report]);

  // إزاحة دقيقة من ارتفاعات مقاسة: scrollToIndex التقديري كان يهبط
  // وسط بطاقة ذكر البحث فيختفي رأسها ونجمتها وتظهر نجمة التالية.
  const exactOffsetFor = useCallback((targetId: string): number | null => {
    const list = itemsRef.current;
    const index = list.findIndex((z) => z.id === targetId);
    if (index < 0) return null;
    return pageScrollOffsetForIndex(
      list.map((z) => layouts.current.get(z.id)?.height),
      index, spacing.md, spacing.md,
    );
  }, []);
  // ركلة قياس عند رسم بطاقة أثناء هبوط بحث: القياس بعد الرسم الفعلي
  // لا بعد مهلة عمياء، والحلقة نفسها تُعرَّف أسفل وتُستدعى عبر مرجع.
  const kickLandingRef = useRef<() => void>(() => {});
  const onCardLayout = useCallback((id: string, _top: number, height: number) => {
    layouts.current.set(id, { id, top: 0, height });
    if (landing.current) kickLandingRef.current();
  }, []);

  // ─── حلقة هبوط بحث: قياس/تصحيح بعد الرسم حتى يستقر رأس البطاقة ───
  // التصحيح الواحد من ارتفاعات السابقات كان يفشل مرتين: هدف عميق لا
  // تُرسم وسائطه فلا قياس كامل أبدًا، وارتفاع يتغير بعد أول قياس (خط/
  // حدّ تمييز) فيقصّ الرأس ونجمته. هنا يُقاس رأس البطاقة المرسومة
  // فعلًا في النافذة مقابل منفذ القائمة ويُصحَّح الفرق، وتُكرَّر
  // القراءة حتى ٣ قراءات مستقرة متتالية أو حدّ محاولات، وسحب
  // المستخدم/طلب جديد يلغيها فورًا فلا تقاتل قيادته.
  const stopLanding = useCallback(() => {
    landing.current = null;
    if (landingTimer.current) clearTimeout(landingTimer.current);
    landingTimer.current = null;
  }, []);

  const finishLanding = useCallback((targetId: string) => {
    stopLanding();
    settledId.current = targetId;
    settledOffset.current = scrollOffset.current;
    userDriving.current = false;
    report(targetId);
  }, [report, stopLanding]);

  const scheduleLandingCheck = useCallback((delayMs: number) => {
    if (landingTimer.current) return;
    landingTimer.current = setTimeout(() => {
      landingTimer.current = null;
      measureLandingRef.current();
    }, delayMs);
  }, []);
  const measureLandingRef = useRef<() => void>(() => {});

  const measureLanding = useCallback(() => {
    const request = landing.current;
    if (!request) return;
    if (generation.current !== request.generation) { stopLanding(); return; }
    request.attempts++;
    const card = cardNodes.current.get(request.id) as
      { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | undefined;
    const viewport = viewportNode.current as
      { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null;
    const retryOrFinish = () => {
      if (landing.current !== request) return;
      if (request.attempts >= PAGE_LANDING_MAX_ATTEMPTS) finishLanding(request.id);
      else scheduleLandingCheck(120);
    };
    if (!card?.measureInWindow || !viewport?.measureInWindow) {
      // الهدف العميق لم يُرسم بعد وقفزة التقدير قصّرت عنه (محاولات
      // scrollToIndex تنفد قبل رسم الوسائط): تقدّم خطوات باتجاه
      // الهدف — يُعرف الاتجاه من فهارس البطاقات المرسومة فعلًا —
      // حتى يدخل نافذة الرسم، ثم يقيس التصحيح رأسه نفسه.
      if (request.attempts >= PAGE_LANDING_MAX_ATTEMPTS) {
        // لم نصل: لا ادعاء استقرار ولا تثبيت هدف لم يُرَ.
        stopLanding();
        settledId.current = null;
        reportReadingCard();
        return;
      }
      if (request.attempts > 1) {
        const list = itemsRef.current;
        const targetIndex = list.findIndex((z) => z.id === request.id);
        const renderedIndexes = [...cardNodes.current.keys()]
          .map((id) => list.findIndex((z) => z.id === id))
          .filter((i) => i >= 0);
        const step = Math.max(viewportHeight.current, 600) * 1.25;
        if (targetIndex >= 0 && renderedIndexes.length > 0) {
          if (Math.max(...renderedIndexes) < targetIndex) {
            listRef.current?.scrollToOffset({ offset: scrollOffset.current + step, animated: false });
          } else if (Math.min(...renderedIndexes) > targetIndex) {
            listRef.current?.scrollToOffset({
              offset: Math.max(0, scrollOffset.current - step), animated: false,
            });
          }
        } else if (targetIndex >= 0) {
          listRef.current?.scrollToIndex({
            index: targetIndex, viewPosition: 0, viewOffset: spacing.md, animated: false,
          });
        }
      }
      scheduleLandingCheck(120);
      return;
    }
    const measureViewport = viewport.measureInWindow.bind(viewport);
    const measureCard = card.measureInWindow.bind(card);
    measureViewport((_vx, viewportTop) => {
      if (landing.current !== request) return;
      measureCard((_cx, cardTop) => {
        if (landing.current !== request) return;
        const correction = pageLandingCorrection({
          cardTop, viewportTop, currentOffset: scrollOffset.current, desiredGap: spacing.md,
        });
        if (!correction) { retryOrFinish(); return; }
        if (correction.settled) {
          request.stable++;
          if (request.stable >= PAGE_LANDING_STABLE_READINGS) { finishLanding(request.id); return; }
          retryOrFinish();
          return;
        }
        request.stable = 0;
        // نهاية القائمة: الإزاحة لا تزيد أكثر ورأس البطاقة ظاهر أسفل
        // الفجوة — استقرار مقبول لا حلقة تصحيح بلا أثر.
        const stuckAtEnd = correction.offset > scrollOffset.current + 2 &&
          Math.abs(scrollOffset.current - request.lastOffset) <= 2 && request.attempts > 3;
        request.lastOffset = scrollOffset.current;
        if (stuckAtEnd && cardTop >= viewportTop) { finishLanding(request.id); return; }
        listRef.current?.scrollToOffset({ offset: correction.offset, animated: false });
        retryOrFinish();
      });
    });
  }, [finishLanding, reportReadingCard, scheduleLandingCheck, stopLanding]);
  measureLandingRef.current = measureLanding;
  kickLandingRef.current = () => scheduleLandingCheck(30);

  // هندسة بطاقات حُذفت لا تبقى، وطلب/استقرار لذكر محذوف يُلغى.
  useEffect(() => {
    const ids = new Set(items.map((z) => z.id));
    for (const id of [...layouts.current.keys()]) {
      if (!ids.has(id)) layouts.current.delete(id);
    }
    if (pending.current && !ids.has(pending.current.id)) pending.current = null;
    if (landing.current && !ids.has(landing.current.id)) stopLanding();
    if (settledId.current && !ids.has(settledId.current)) settledId.current = null;
  }, [items, stopLanding]);

  useEffect(() => () => {
    generation.current++;
    pending.current = null;
    stopLanding();
    clearTimers();
  }, [clearTimers, stopLanding]);

  // طلب تمرير صريح بالمعرّف: يُحلّ الفهرس لحظة التنفيذ بعد فحص الصلاحية،
  // فحذف/إعادة ترتيب أثناء المهلة لا يمرّر لذكر حلّ في الفهرس القديم.
  useEffect(() => {
    const gen = ++generation.current;
    clearTimers();
    stopLanding();
    settledId.current = null;
    userDriving.current = false;
    const targetId = activeIdRef.current;
    const targetIndex = resolveDeferredScrollIndex(itemsRef.current.map((z) => z.id), targetId);
    if (!targetId || targetIndex < 0) {
      pending.current = null;
      return;
    }
    if (targetIndex === 0 && scrollOffset.current <= 1) {
      pending.current = null;
      settledId.current = targetId;
      settledOffset.current = scrollOffset.current;
      lastReportedId.current = targetId;
      return;
    }
    pending.current = { id: targetId, generation: gen, attempts: 0, arrivedOffset: null };
    // هبوط تمييز بحث فقط: حلقة قياس/تصحيح بعد الرسم حتى يستقر الرأس.
    if (targetId === highlightedIdRef.current) {
      landing.current = { id: targetId, generation: gen, attempts: 0, stable: 0, lastOffset: -1 };
      scheduleLandingCheck(160);
    }
    const timer = setTimeout(() => {
      if (generation.current !== gen || pending.current?.id !== targetId) return;
      const index = resolveDeferredScrollIndex(itemsRef.current.map((z) => z.id), targetId);
      if (index < 0) { pending.current = null; return; }
      const exact = exactOffsetFor(targetId);
      if (exact !== null) {
        listRef.current?.scrollToOffset({ offset: exact, animated: scrollAnimated && !reduceMotion });
      } else {
        listRef.current?.scrollToIndex({
          index,
          viewPosition: 0,
          viewOffset: spacing.md,
          animated: scrollAnimated && !reduceMotion,
        });
      }
    }, 60);
    timers.current.push(timer);
    // شبكة أمان: إن لم يصل إشعار وصول، ارفع الكتم وبلّغ بطاقة القراءة الفعلية.
    const release = setTimeout(() => {
      if (generation.current !== gen || pending.current?.id !== targetId) return;
      if (landing.current?.id === targetId) {
        // حلقة الهبوط ما زالت تصحّح: ارفع كتم الانتظار ودعها تثبّت وتبلّغ.
        pending.current = null;
        return;
      }
      const arrived = pending.current.arrivedOffset !== null;
      pending.current = null;
      if (arrived) {
        // وصل الهدف لكن الحركة لم تستقر في المهلة: ثبّته هو لا مجاوره.
        settledId.current = targetId;
        settledOffset.current = scrollOffset.current;
        report(targetId);
      } else {
        settledId.current = null;
        reportReadingCard();
      }
    }, 1200);
    timers.current.push(release);
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollSignal]);

  // مرجع ثابت دائماً: تغيير onViewableItemsChanged بعد التركيب يرمي RN تحذيراً.
  const settlePending = useCallback(() => {
    const request = pending.current;
    if (!request || request.arrivedOffset === null) return;
    pending.current = null;
    settledId.current = request.id;
    settledOffset.current = scrollOffset.current;
    clearTimers();
    report(request.id);
  }, [clearTimers, report]);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const viewableIds = viewableItems
      .filter((v) => v.isViewable && v.item)
      .map((v) => (v.item as ReaderItem).id);
    lastViewableIds.current = viewableIds;
    if (pending.current) {
      // D2: ظهور الهدف وسط حركة متحرك ليس وصولاً مستقراً؛ سجّل الوصول
      // وانتظر ثبات الإزاحة (أو انتهاء الزخم) قبل تثبيت settledOffset،
      // فلا تُفسَّر بقية الحركة قيادة مستخدم ويرتد النشط.
      if (viewableIds.includes(pending.current.id) && pending.current.arrivedOffset === null) {
        pending.current.arrivedOffset = scrollOffset.current;
        const targetId = pending.current.id;
        const checkStability = () => {
          const request = pending.current;
          if (!request || request.id !== targetId || request.arrivedOffset === null) return;
          if (isScrollOffsetStable(request.arrivedOffset, scrollOffset.current)) {
            settlePending();
          } else {
            request.arrivedOffset = scrollOffset.current;
            timers.current.push(setTimeout(checkStability, 350));
          }
        };
        timers.current.push(setTimeout(checkStability, 350));
      }
      return; // إشعار انتقالي أثناء الاستعادة لا يكتب مرساة
    }
    reportReadingCard();
  }, [reportReadingCard, settlePending]);

  const renderItem = useCallback(({ item, index }: { item: ReaderItem; index: number }) => (
    <PageCard
      item={item}
      index={index}
      category={category}
      localFontSize={localFontOverrides[item.id]}
      highlighted={highlightedId === item.id}
      styles={styles}
      glassPanel={glassStyles.glassPanel}
      colors={colors}
      onManage={onManage}
      onCardLayout={onCardLayout}
      registerFocusRef={registerFocusRef}
      registerCardNode={registerCardNode}
    />
    // activeIndex في التبعيات + extraData: إعادة رسم عند تغيّر النشط
    // فلا يبقى مرجع تركيز TalkBack على بطاقة سابقة.
  ), [category, localFontOverrides, highlightedId, styles, glassStyles, colors, onManage, onCardLayout, registerFocusRef, registerCardNode, activeIndex]);

  const keyExtractor = useCallback((item: ReaderItem) => item.id, []);

  return (
    <View ref={viewportNode} style={styles.viewport}>
    <FlatList
      ref={listRef}
      data={items}
      extraData={activeIndex}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      initialNumToRender={6}
      windowSize={7}
      removeClippedSubviews={false}
      onLayout={(e) => { viewportHeight.current = e.nativeEvent.layout.height; }}
      onScroll={(e) => {
        scrollOffset.current = e.nativeEvent.contentOffset.y;
        // عجلة/لوحة لمس لا تطلق onScrollBeginDrag: ابتعاد واضح عن إزاحة
        // الاستقرار يعني أن المستخدم يقود، فيُرفع الاستقرار وتتبع القراءة.
        if (!pending.current && !landing.current && settledId.current && !userDriving.current &&
          Math.abs(scrollOffset.current - settledOffset.current) > 32) {
          settledId.current = null;
          userDriving.current = true;
        }
        if (userDriving.current) reportReadingCard();
      }}
      scrollEventThrottle={100}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={VIEWABILITY_CONFIG}
      onScrollBeginDrag={() => {
        // المستخدم أخذ القيادة: ألغِ الاستعادة ومؤقتاتها ومحاولاتها فوراً،
        // وأي حدث فشل متأخر بعدها لا يقاتل سحبه.
        generation.current++;
        pending.current = null;
        stopLanding();
        settledId.current = null;
        userDriving.current = true;
        clearTimers();
      }}
      onMomentumScrollEnd={() => {
        if (pending.current?.arrivedOffset !== null && pending.current) {
          settlePending();
          userDriving.current = false;
          return;
        }
        reportReadingCard();
        userDriving.current = false;
        settledId.current = lastReportedId.current;
        settledOffset.current = scrollOffset.current;
      }}
      onScrollToIndexFailed={(info) => {
        const request = pending.current;
        if (!request) return;
        const failedId = itemsRef.current[info.index]?.id;
        if (failedId !== request.id) return;
        const restoringIndex = resolveDeferredScrollIndex(
          itemsRef.current.map((z) => z.id), request.id);
        // حد فعلي عبر كل أحداث الفشل، مربوط بجيل الطلب وهدفه بالمعرّف.
        if (!shouldRetryPageScroll({
          attempts: request.attempts,
          eventGeneration: request.generation,
          requestGeneration: generation.current,
          eventIndex: info.index,
          restoringIndex,
        })) return;
        request.attempts++;
        if (request.attempts >= MAX_PAGE_SCROLL_RETRIES) {
          // آخر محاولة: الإزاحة التقديرية وحدها، ثم يرفع مؤقت الأمان الكتم.
        }
        listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
        const targetId = request.id;
        const gen = request.generation;
        const timer = setTimeout(() => {
          if (generation.current !== gen || pending.current?.id !== targetId) return;
          const index = resolveDeferredScrollIndex(itemsRef.current.map((z) => z.id), targetId);
          if (index < 0) { pending.current = null; return; }
          const exact = exactOffsetFor(targetId);
        if (exact !== null) listRef.current?.scrollToOffset({ offset: exact, animated: false });
        else listRef.current?.scrollToIndex({ index, viewPosition: 0, viewOffset: spacing.md, animated: false });
        }, 80);
        timers.current.push(timer);
      }}
      ListFooterComponent={<Text style={[styles.footer, { color: colors.textSecondary }]}>نهاية الورد</Text>}
    />
    </View>
  );
});
PageMode.displayName = 'PageMode';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  viewport: { flex: 1 },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
  card: { marginBottom: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  highlighted: { borderWidth: 2, borderColor: colors.secondary, backgroundColor: colors.secondarySurfaceStrong },
  completed: { borderColor: colors.secondaryBorder },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  textWrap: { paddingHorizontal: spacing.sm },
  footer: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, textAlign: 'center', paddingVertical: spacing.md },
});
