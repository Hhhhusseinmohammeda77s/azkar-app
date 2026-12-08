import React, { useCallback, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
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
import type { ZekrWithProgress } from '@/types/athkar';

interface AthkarCardProps {
  zekr: ZekrWithProgress;
  onManage?: (zekrId: string) => void;
  localFontSize?: number;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const RADIUS = 28;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const cleanSegmentText = (text: string) => {
  if (!text) return '';
  // 1. Remove (, ), [, ], and " (standard quotes)
  let cleaned = text.replace(/[()[\]"]/g, '');
  // 2. Replace multiple spaces with a single space, and trim edges
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  // 3. Remove the end-of-verse symbol ۝
  cleaned = cleaned.replace(/۝/g, '').replace(/\u06DD/g, '');
  return cleaned;
};

interface TextSegment {
  text: string;
  isBasmala: boolean;
  isQuranic: boolean;
}

const parseZekrText = (text: string, isQuran: boolean): TextSegment[] => {
  if (!text) return [];

  const basmalaPattern = 'بسم الله الرحمن الرحيم';
  const parts = text.split(basmalaPattern);
  const segments: TextSegment[] = [];

  const checkQuranic = (line: string) => {
    return isQuran && (/[﴿﴾١٢٣٤٥٦٧٨٩٠]/.test(line));
  };

  if (parts.length === 1) {
    const lines = text.split('\n');
    lines.forEach((line) => {
      const cleaned = cleanSegmentText(line);
      if (cleaned) {
        segments.push({
          text: cleaned,
          isBasmala: false,
          isQuranic: checkQuranic(line),
        });
      }
    });
    return segments;
  }

  parts.forEach((part, index) => {
    if (index > 0) {
      segments.push({
        text: 'بسم الله الرحمن الرحيم',
        isBasmala: true,
        isQuranic: true,
      });
    }

    const lines = part.split('\n');
    lines.forEach((line) => {
      const cleaned = cleanSegmentText(line);
      if (cleaned) {
        segments.push({
          text: cleaned,
          isBasmala: false,
          isQuranic: checkQuranic(line),
        });
      }
    });
  });

  return segments;
};

export const AthkarCard: React.FC<AthkarCardProps> = React.memo(
  ({ zekr, onManage, localFontSize }) => {
    const { colors, glows, glassStyles, createStyles } = useAppTheme();
    const styles = createStyles(createScreenStyles);
    const globalFontSize   = useSettingsStore((state) => state.athkarFontSize);
    const athkarFontSize   = localFontSize ?? globalFontSize;
    const incrementCount = useTasbeehStore((state) => state.incrementCount);
    
    const favorites = usePreferenceStore((state) => state.favorites);
    const toggleFavorite = usePreferenceStore((state) => state.toggleFavorite);
    const isFavorited = favorites.includes(zekr.id);

    const targetCount = useMemo(
      () => (zekr.count > 0 ? zekr.count : 1),
      [zekr.count]
    );

    const progress = useSharedValue(zekr.currentCount / targetCount);
    const cardScale = useSharedValue(1);
    const ringScale = useSharedValue(1);

    useEffect(() => {
      progress.value = withSpring(zekr.currentCount / targetCount, {
        damping: 14,
        stiffness: 120,
      });

      if (zekr.isCompleted) {
        ringScale.value = withSequence(
          withSpring(1.15, { damping: 10 }),
          withSpring(1, { damping: 12 })
        );
      }
    }, [zekr.currentCount, zekr.isCompleted, targetCount, progress, ringScale]);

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
      if (zekr.isCompleted) return;

      incrementCount(zekr.id, targetCount);

      if (zekr.currentCount + 1 >= targetCount) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }, [zekr.id, zekr.currentCount, zekr.isCompleted, targetCount, incrementCount]);

    const handleFavoritePress = useCallback((e: any) => {
      e.stopPropagation();
      toggleFavorite(zekr.id);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    const athkarLineHeight = athkarFontSize * 1.65;
    const isQuran = /[\u06DD﴿﴾]/.test(zekr.zekr);

    const segments = useMemo(() => {
      return parseZekrText(zekr.zekr, isQuran);
    }, [zekr.zekr, isQuran]);

    return (
      <AnimatedPressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onLongPress={handleLongPress}
        delayLongPress={400}
        style={({ pressed }) => [
          styles.card,
          glassStyles.glassPanel,
          cardAnimatedStyle,
          pressed && !zekr.isCompleted && { opacity: 0.95 },
        ]}
        accessible={true}
        accessibilityLabel={`عداد التسبيح، ${zekr.currentCount} من ${targetCount}`}
        accessibilityRole="button"
      >
        <View style={styles.textContent}>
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
                      textAlign: 'center',
                      marginVertical: spacing.md,
                    },
                  ]}
                  selectable={true}
                  accessible={true}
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
                      // 'auto' = المحاذاة الطبيعية (يمين للنص العربي). لا تستخدم 'right' هنا:
                      // مع RTL يعكسها React Native على Android فتظهر النصوص يساراً.
                      textAlign: 'auto',
                      marginVertical: spacing.xs,
                    },
                  ]}
                  selectable={true}
                  accessible={true}
                  accessibilityRole="text"
                >
                  {seg.text}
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
                accessible={true}
                accessibilityRole="text"
              >
                {seg.text}
              </Text>
            );
          })}

          {zekr.description.length > 0 && (
            <Text style={styles.description}>
              {zekr.description}
            </Text>
          )}
        </View>

        <View style={styles.footer}>
          {zekr.reference.length > 0 ? (
            <Text style={styles.reference}>
              {zekr.reference}
            </Text>
          ) : (
            <View style={styles.flexSpacer} />
          )}

          {/* زر المفضلة في الـ footer بعيداً عن النص */}
          <Pressable
            onPress={handleFavoritePress}
            style={styles.favoriteButton}
            hitSlop={12}
            accessibilityLabel={isFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            accessibilityRole="button"
          >
            <Ionicons
              name={isFavorited ? 'star' : 'star-outline'}
              size={18}
              color={isFavorited ? colors.secondary : colors.textSecondary}
            />
          </Pressable>

          <Animated.View style={[
            styles.ringContainer,
            zekr.isCompleted && glows.secondary,
            zekr.isCompleted && styles.androidGlowFix,
            ringAnimatedStyle
          ]}>
            <Svg width={56} height={56} viewBox="0 0 64 64" style={styles.svg}>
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
                <Ionicons
                  name="checkmark"
                  size={22}
                  color={colors.secondary}
                />
              ) : (
                <Text style={[styles.counterText, { color: progressColor }]}>
                  {zekr.currentCount}/{targetCount}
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
    overflow: 'hidden',
    position: 'relative',
  },
  favoriteButton: {
    padding: spacing.xs,
    marginLeft: spacing.sm,
  },
  textContent: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    width: '100%',
    alignItems: 'stretch',
  },
  basmalaText: {
    writingDirection: 'rtl',
    width: '100%',
    alignSelf: 'center',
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
    backgroundColor: colors.footerTint, // slight tint for footer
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
    paddingRight: spacing.sm,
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
  },
  counterText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    textAlign: 'center',
  },
});
