import React, { useCallback, useMemo, useEffect, useImperativeHandle, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, findNodeHandle, type LayoutChangeEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  withSpring,
  withSequence,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useReaderStore } from '@/store/useReaderStore';
import type { ZekrWithProgress } from '@/types/athkar';
import { splitVerseMarkerText } from '@/utils/verseMarker';
import { formatCountArabic } from '@/utils/readerMode';

export interface AthkarCardHandle {
  zekrId: string;
  measureText: View['measureInWindow'];
  getFocusableNode: () => number | null;
}

interface AthkarCardProps {
  zekr: ZekrWithProgress;
  onManage?: (zekrId: string) => void;
  localFontSize?: number;
  highlighted?: boolean;
  cardRef?: React.Ref<AthkarCardHandle>;
  onTextLayout?: (zekrId: string, event: LayoutChangeEvent) => void;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const RADIUS = 28;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const cleanSegmentText = (text: string) => text.replace(/\s+/g, ' ').trim();

interface TextSegment {
  text: string;
  isBasmala: boolean;
  isQuranic: boolean;
}

const BASMALA = 'بسم الله الرحمن الرحيم';
const BASMALA_MARK = /[\u0640\u064B-\u0652\u0654\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED]/;

const parseZekrText = (text: string, isQuran: boolean): TextSegment[] => {
  const segments: TextSegment[] = [];
  const append = (source: string, isBasmala: boolean) => {
    const cleaned = cleanSegmentText(source);
    if (cleaned) {
      segments.push({
        text: cleaned,
        isBasmala,
        isQuranic: isBasmala || (isQuran && /[﴿﴾١٢٣٤٥٦٧٨٩٠]/.test(cleaned)),
      });
    }
  };

  for (const rawLine of text.split('\n')) {
    const line = cleanSegmentText(rawLine);
    // Match on a comparison copy; offsets keep inline matches and their marks intact.
    let plain = '';
    const offsets: number[] = [];
    for (let i = 0; i < line.length; i++) {
      const char = line.charAt(i);
      if (BASMALA_MARK.test(char)) continue;
      offsets.push(i);
      plain += char === 'ٱ' ? 'ا' : char;
    }
    offsets.push(line.length);

    let cursor = 0;
    let match = plain.indexOf(BASMALA);
    while (match !== -1) {
      const start = offsets[match]!;
      const end = offsets[match + BASMALA.length]!;
      append(line.slice(cursor, start), false);
      append(line.slice(start, end), true);
      cursor = end;
      match = plain.indexOf(BASMALA, match + BASMALA.length);
    }
    append(line.slice(cursor), false);
  }
  return segments;
};

export const AthkarCard: React.FC<AthkarCardProps> = React.memo(
  ({ zekr, onManage, localFontSize, highlighted = false, cardRef, onTextLayout }) => {
    const rootRef = useRef<View>(null);
    const textRef = useRef<View>(null);
    useImperativeHandle(cardRef, () => ({
      zekrId: zekr.id,
      measureText: (callback) => {
        const text = textRef.current;
        if (text) text.measureInWindow(callback);
        else callback(0, 0, 0, 0);
      },
      getFocusableNode: () => findNodeHandle(rootRef.current),
    }), [zekr.id]);
    const { colors, glows, glassStyles, createStyles, fontScale, reduceMotion } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const globalFontSize = useSettingsStore((state) => state.athkarFontSize);
    const athkarFontSize = localFontSize ?? globalFontSize;
    const incrementCount = useTasbeehStore((state) => state.incrementCount);
    const favorites = usePreferenceStore((state) => state.favorites);
    const toggleFavorite = usePreferenceStore((state) => state.toggleFavorite);
    const isFavorited = favorites.includes(zekr.id);

    const targetCount = useMemo(
      // عدد غير معروف: الهدف للعدّ مرة واحدة (نقرة = عدّة)، أما العرض فيُظهر «—».
      () => (typeof zekr.count === 'number' && zekr.count > 0 ? zekr.count : 1),
      [zekr.count]
    );

    const progress = useSharedValue(zekr.currentCount / targetCount);
    const cardScale = useSharedValue(1);
    const ringScale = useSharedValue(1);

    useEffect(() => {
      const nextProgress = zekr.currentCount / targetCount;
      progress.value = reduceMotion ? nextProgress : withSpring(nextProgress, {
        damping: 14,
        stiffness: 120,
      });
      if (reduceMotion) {
        ringScale.value = 1;
      } else if (zekr.isCompleted) {
        ringScale.value = withSequence(
          withSpring(1.15, { damping: 10 }),
          withSpring(1, { damping: 12 })
        );
      }
    }, [zekr.currentCount, zekr.isCompleted, targetCount, progress, ringScale, reduceMotion]);

    const handlePressIn = useCallback(() => {
      if (zekr.isCompleted) return;
      cardScale.value = withSpring(0.98, { damping: 15 });
    }, [zekr.isCompleted, cardScale]);

    const handlePressOut = useCallback(() => {
      if (zekr.isCompleted) return;
      cardScale.value = withSpring(1, { damping: 15 });
    }, [zekr.isCompleted, cardScale]);

    const handleLongPress = useCallback(() => {
      if (onManage) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        onManage(zekr.id);
      }
    }, [onManage, zekr.id]);

    const handlePress = useCallback(() => {
      // القبول والاهتزاز من نتيجة المخزن لا لقطة رسم؛ وإيصال التراجع يُسجَّل
      // هنا أيضاً حتى يعمل تراجع القارئ بعد عدّ من المفضلة.
      const result = incrementCount(zekr.id, targetCount);
      if (!result.accepted) return;
      useReaderStore.getState().recordCounted({
        id: zekr.id, target: targetCount, category: zekr.category, countAfter: result.countAfter,
      });
      if (result.becameComplete) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }, [zekr.id, zekr.category, targetCount, incrementCount]);

    const handleFavoritePress = useCallback((e: import('react-native').GestureResponderEvent) => {
      e.stopPropagation();
      toggleFavorite(zekr.id);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, [toggleFavorite, zekr.id]);

    const animatedProps = useAnimatedProps(() => ({
      strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
    }));
    const cardAnimatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: cardScale.value }],
    }));
    const ringAnimatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: ringScale.value }],
    }));

    const progressColor = zekr.isCompleted ? colors.secondary : colors.primary;
    const ringSize = 56 * Math.max(1, fontScale);
    const isQuran = /[\u06DD﴿﴾]/.test(zekr.zekr);
    const segments = useMemo(() => parseZekrText(zekr.zekr, isQuran), [zekr.zekr, isQuran]);

    return (
      <AnimatedPressable
        ref={rootRef}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onLongPress={handleLongPress}
        delayLongPress={400}
        style={({ pressed }) => [
          styles.card,
          glassStyles.glassPanel,
          highlighted && styles.highlightedCard,
          cardAnimatedStyle,
          pressed && !zekr.isCompleted && { opacity: 0.95 },
        ]}
        accessible={true}
        // BH2-12: for unknown-count zekr the visual counter shows "—"; the
        // label must not announce "X من 1" for the same zekr.
        accessibilityLabel={`ذكر: ${cleanSegmentText(zekr.zekr)}. ${typeof zekr.count === 'number' && zekr.count > 0 ? formatCountArabic(zekr.currentCount, targetCount, true) : 'العدد غير محدد'}${zekr.isCompleted ? '، مكتمل' : ''}`}
        accessibilityHint={zekr.isCompleted ? undefined : 'انقر للعد، أو انقر مطولًا لإدارة الذكر'}
        accessibilityState={{ checked: zekr.isCompleted }}
        accessibilityRole="button"
      >
        {onManage && (
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              onManage(zekr.id);
            }}
            style={styles.menuButton}
            accessibilityRole="button"
            accessibilityLabel={`إدارة الذكر: ${cleanSegmentText(zekr.zekr).slice(0, 60)}${cleanSegmentText(zekr.zekr).length > 60 ? '…' : ''}`}
          >
            <Ionicons accessible={false} name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
          </Pressable>
        )}
        <View style={styles.textContent}>
          <View
            ref={textRef}
            collapsable={false}
            style={styles.zekrTextContent}
            onLayout={onTextLayout ? (event) => onTextLayout(zekr.id, event) : undefined}
          >
          {segments.map((seg, idx) => {
            if (seg.isBasmala) {
              return (
                <Text
                  key={idx}
                  style={[
                    styles.basmalaText,
                    {
                      fontFamily: typography.fonts.quran,
                      fontSize: athkarFontSize * 1.1,
                      lineHeight: athkarFontSize * 1.1 * 1.8,
                      color: colors.secondary,
                      textAlign: 'auto',
                      marginVertical: spacing.md,
                    },
                  ]}
                  selectable={true}
                  accessible={false}
                  accessibilityRole="text"
                >
                  {seg.text}
                </Text>
              );
            }

            if (seg.isQuranic) {
              return (
                <Text
                  key={idx}
                  style={[
                    styles.zekrTextPart,
                    {
                      fontFamily: typography.fonts.quran,
                      fontSize: athkarFontSize,
                      lineHeight: athkarFontSize * 1.65,
                      color: colors.textAthkar,
                      textAlign: 'auto',
                      marginVertical: spacing.xs,
                    },
                  ]}
                  selectable={true}
                  accessible={false}
                  accessibilityRole="text"
                >
                  {splitVerseMarkerText(seg.text).map((displaySegment, displayIdx) =>
                    displaySegment.isVerseMarker ? (
                      <Text
                        key={displayIdx}
                        style={{ fontFamily: typography.fonts.athkar }}
                        accessible={false}
                      >
                        {displaySegment.text}
                      </Text>
                    ) : displaySegment.text
                  )}
                </Text>
              );
            }

            return (
              <Text
                key={idx}
                style={[
                  styles.instructionText,
                  {
                    fontFamily: typography.fonts.athkar,
                    fontSize: athkarFontSize * 0.88,
                    lineHeight: athkarFontSize * 0.88 * 1.8,
                    color: colors.textSecondary,
                    textAlign: 'auto',
                    marginVertical: spacing.xs,
                  },
                ]}
                selectable={true}
                accessible={false}
                accessibilityRole="text"
              >
                {seg.text}
              </Text>
            );
          })}
          </View>

          {zekr.description.length > 0 && (
            <Text style={styles.description}>{zekr.description}</Text>
          )}
        </View>

        <View style={styles.footer}>
          {zekr.reference.length > 0 ? (
            <Text style={styles.reference}>{zekr.reference}</Text>
          ) : (
            <View style={styles.flexSpacer} />
          )}

          <Pressable
            onPress={handleFavoritePress}
            style={styles.favoriteButton}
            hitSlop={12}
            accessibilityLabel={`${isFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}: ${cleanSegmentText(zekr.zekr).slice(0, 60)}${cleanSegmentText(zekr.zekr).length > 60 ? '…' : ''}`}
            accessibilityRole="button"
          >
            <Ionicons accessible={false}
              name={isFavorited ? 'star' : 'star-outline'}
              size={22}
              color={isFavorited ? colors.secondary : colors.textSecondary}
            />
          </Pressable>

          <Animated.View style={[
            styles.ringContainer,
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              transform: [{ translateY: (ringSize - 56) / 2 }],
            },
            zekr.isCompleted && glows.secondary,
            zekr.isCompleted && styles.androidGlowFix,
            ringAnimatedStyle,
          ]}>
            <Svg width={ringSize} height={ringSize} viewBox="0 0 64 64" style={styles.svg}>
              <Circle
                cx="32"
                cy="32"
                r={RADIUS}
                stroke={colors.surfaceHighlight}
                strokeWidth="4"
                fill="none"
              />
              <AnimatedCircle
                cx="32"
                cy="32"
                r={RADIUS}
                stroke={progressColor}
                strokeWidth="4"
                fill="none"
                strokeDasharray={CIRCUMFERENCE}
                animatedProps={animatedProps}
                strokeLinecap="round"
                rotation="-90"
                origin="32, 32"
              />
            </Svg>
            <View style={styles.counterContent}>
              {zekr.isCompleted ? (
                <Ionicons accessible={false} name="checkmark" size={22} color={colors.secondary} />
              ) : (
                <Text
                  style={[styles.counterText, { color: progressColor }]}
                  accessible={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {/* داخل حلقة ٥٦dp: «العدد غير محدد» (٧٧dp) تلتف وتُقصّ،
                      فالمرئي «—» والنص الكامل في التسمية الصوتية للبطاقة. */}
                  {typeof zekr.count === 'number' && zekr.count > 0
                    ? formatCountArabic(zekr.currentCount, targetCount, true)
                    : '—'}
                </Text>
              )}
            </View>
          </Animated.View>
        </View>
      </AnimatedPressable>
    );
  }
);

AthkarCard.displayName = 'AthkarCard';

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  card: {
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    overflow: 'hidden',
    position: 'relative',
  },
  highlightedCard: {
    borderWidth: 2,
    borderColor: colors.secondary,
    // Light redesign: token instead of the hardcoded gold wash (tell #6).
    backgroundColor: colors.secondarySurfaceStrong,
  },
  menuButton: {
    width: 48,
    height: 48,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: spacing.sm,
  },
  textContent: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    width: '100%',
    alignItems: 'stretch',
  },
  zekrTextContent: {
    width: '100%',
    alignItems: 'stretch',
  },
  basmalaText: {
    writingDirection: 'rtl',
    alignSelf: 'center',
    maxWidth: '100%',
  },
  zekrTextPart: {
    writingDirection: 'rtl',
    width: '100%',
    alignSelf: 'stretch',
  },
  instructionText: {
    writingDirection: 'rtl',
    width: '100%',
    alignSelf: 'stretch',
  },
  description: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
    writingDirection: 'rtl',
    width: '100%',
    marginTop: spacing.md,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    backgroundColor: colors.footerTint,
  },
  reference: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.textHighlight,
    textAlign: 'auto',
    writingDirection: 'rtl',
    fontStyle: 'italic',
    paddingEnd: spacing.sm,
  },
  flexSpacer: {
    flex: 1,
  },
  ringContainer: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 28,
  },
  androidGlowFix: {
    borderWidth: 1.5,
    borderColor: colors.secondary,
  },
  svg: {
    position: 'absolute',
  },
  counterContent: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: spacing.xs,
  },
  counterText: {
    fontFamily: typography.fonts.uiBold,
    // «١٠٠ من ١٠٠» أوسع من الحلقة بخط ١٢: خط ١١ + adjustsFontSizeToFit
    // يصغّره عند الحاجة بدل الالتفاف داخل الحلقة.
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});