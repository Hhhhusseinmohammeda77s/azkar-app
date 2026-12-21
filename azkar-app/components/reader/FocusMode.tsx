// components/reader/FocusMode.tsx — «المِحراب»: ذكر واحد، عدّ من زر ثابت خارج Dock
import React, { useCallback, useEffect, useRef } from 'react';
import { Pressable, ScrollView, Text, View, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import {
  formatCountArabic, isKnownCount, offsetFromScrollRatio, scrollRatioFromOffset, targetOf,
} from '@/utils/readerMode';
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

export const FocusMode = React.memo(({ item, category, localFontSize, initialRatio, onManage, sessionGeneration, onScrollRatio, registerFocusRef }: Props) => {
  const { colors, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const currentCount = useTasbeehStore((s) => s.dailyProgress[item.id] ?? 0);
  const isFavorited = usePreferenceStore((s) => s.favorites.includes(item.id));
  const toggleFavorite = usePreferenceStore((s) => s.toggleFavorite);
  const target = targetOf(item.count);
  const known = isKnownCount(item.count);
  const isCompleted = currentCount >= target;
  const onCount = useCountAction(item.id, category, item.count);

  const scrollRef = useRef<ScrollView>(null);
  const dims = useRef({ content: 0, layout: 0 });
  const appliedFor = useRef<string | null>(null);
  const restoring = useRef(false);
  const restoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userScrolled = useRef(false);
  const lastRatio = useRef(initialRatio);
  const reportedRatio = useRef(initialRatio);
  const pendingRatio = useRef(initialRatio);
  // هوية آخر ذكر/جيل فعلياً: تنظيف المغادرة لا يكتب باسم أول تركيب.
  const identityRef = useRef({ id: item.id, generation: sessionGeneration, onScrollRatio });
  identityRef.current = { id: item.id, generation: sessionGeneration, onScrollRatio };
  const prevIdentityRef = useRef<{ id: string; generation: number } | null>(null);

  const clearRestoreTimer = useCallback(() => {
    if (restoreTimer.current) clearTimeout(restoreTimer.current);
    restoreTimer.current = null;
  }, []);

  const applyRatio = useCallback(() => {
    if (appliedFor.current === item.id || userScrolled.current) return;
    const { content, layout } = dims.current;
    if (content <= 0 || layout <= 0) return;
    appliedFor.current = item.id;
    const y = offsetFromScrollRatio(pendingRatio.current, content, layout);
    restoring.current = true; // حدث الاستعادة البرمجي لا يُحفظ كموضع جديد
    scrollRef.current?.scrollTo({ y, animated: false });
    clearRestoreTimer();
    // كتم استعادة مخزّن يُلغى عند التفكيك/تبديل ذكر/جلسة/سحب/وصول.
    restoreTimer.current = setTimeout(() => {
      restoreTimer.current = null;
      restoring.current = false;
    }, 600);
  }, [item.id, clearRestoreTimer]);

  // تبديل مالك/ذكر على نفس المكوّن: ثبّت موضع السابق بهويته ثم صفّر.
  useEffect(() => {
    const prev = prevIdentityRef.current;
    prevIdentityRef.current = { id: item.id, generation: sessionGeneration };
    if (!prev || (prev.id === item.id && prev.generation === sessionGeneration)) return;
    clearRestoreTimer();
    if (userScrolled.current && Math.abs(lastRatio.current - reportedRatio.current) >= 0.005) {
      onScrollRatio(prev.id, lastRatio.current, prev.generation);
    }
    appliedFor.current = null;
    restoring.current = false;
    userScrolled.current = false;
    dims.current = { content: 0, layout: 0 };
    pendingRatio.current = initialRatio;
    lastRatio.current = initialRatio;
    reportedRatio.current = initialRatio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, sessionGeneration]);

  // عند المغادرة: ألغِ المؤقت وثبّت آخر موضع بهوية آخر ذكر لا أول تركيب.
  useEffect(() => () => {
    clearRestoreTimer();
    const identity = identityRef.current;
    if (userScrolled.current && Math.abs(lastRatio.current - reportedRatio.current) >= 0.005) {
      identity.onScrollRatio(identity.id, lastRatio.current, identity.generation);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fade = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) { fade.value = 1; return; }
    fade.value = 0;
    fade.value = withTiming(1, { duration: 180 });
  }, [item.id, reduceMotion, fade]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  const reportRatio = useCallback(() => {
    if (!userScrolled.current) return;
    if (Math.abs(lastRatio.current - reportedRatio.current) < 0.005) return;
    reportedRatio.current = lastRatio.current;
    onScrollRatio(item.id, lastRatio.current, sessionGeneration);
  }, [onScrollRatio, item.id, sessionGeneration]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    dims.current = { content: contentSize.height, layout: layoutMeasurement.height };
    if (restoring.current) {
      const targetY = offsetFromScrollRatio(pendingRatio.current, contentSize.height, layoutMeasurement.height);
      if (Math.abs(contentOffset.y - targetY) <= 2) { restoring.current = false; clearRestoreTimer(); }
      return;
    }
    if (!userScrolled.current) return; // أحداث برمجية/تخطيط لا تكتب مرساة
    lastRatio.current = scrollRatioFromOffset(contentOffset.y, contentSize.height, layoutMeasurement.height);
  }, [clearRestoreTimer]);

  return (
    <View style={styles.wrap}>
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
      <Animated.View style={[styles.scroll, fadeStyle]}>
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={100}
          onScrollBeginDrag={() => { userScrolled.current = true; restoring.current = false; clearRestoreTimer(); }}
          onScrollEndDrag={reportRatio}
          onMomentumScrollEnd={reportRatio}
          onLayout={(e) => { dims.current.layout = e.nativeEvent.layout.height; applyRatio(); }}
          onContentSizeChange={(_w, h) => { dims.current.content = h; applyRatio(); }}
        >
          <View style={styles.readingSurface}>
            <DhikrText
              zekr={item.zekr}
              description={item.description}
              reference={item.reference}
              localFontSize={localFontSize}
              centered
            />
          </View>
        </ScrollView>
      </Animated.View>
      <Pressable
        ref={(node) => registerFocusRef?.(item.id, node)}
        onPress={onCount}
        disabled={isCompleted}
        style={({ pressed }) => [styles.countBar, isCompleted && styles.countBarDone, pressed && !isCompleted && { opacity: reduceMotion ? 0.94 : 0.88 }]}
        accessibilityRole="button"
        accessibilityLabel={isCompleted
          ? `ذكر مكتمل، ${formatCountArabic(currentCount, target, known)}`
          : `عدّ الذكر، ${formatCountArabic(currentCount, target, known)}`}
        accessibilityState={{ disabled: isCompleted }}
      >
        <Text
          style={[styles.countText, { color: isCompleted ? colors.secondary : colors.onAccent }]}
          maxFontSizeMultiplier={1.3}
        >
          {isCompleted
            ? 'مكتمل'
            : known
              ? `${formatCountArabic(currentCount, target, known)} — اضغط للعدّ`
              : 'العدد غير محدد — اضغط للعدّ'}
        </Text>
      </Pressable>
    </View>
  );
});
FocusMode.displayName = 'FocusMode';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: spacing.lg },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.xs },
  readingSurface: {
    flex: 1,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radius.lg,
    backgroundColor: colors.neutralSurfaceSoft,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  countBar: {
    minHeight: 60, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.md, backgroundColor: colors.primary,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.sm,
  },
  countBarDone: { backgroundColor: colors.secondarySurface, borderWidth: 1, borderColor: colors.secondaryBorder },
  countText: { fontFamily: typography.fonts.uiBold, fontSize: 20, lineHeight: 28, fontVariant: ['tabular-nums'], textAlign: 'center' },
});
