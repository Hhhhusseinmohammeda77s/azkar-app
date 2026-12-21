// components/reader/CounterStrip.tsx — شريط عدّ أسفل بطاقة الصفحة، هدف لمس واسع
import React from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatCountArabic, isKnownCount, targetOf } from '@/utils/readerMode';
import { useCountAction } from './useCountAction';

interface Props {
  id: string;
  category: string;
  count: number | undefined;
  currentCount: number;
  isCompleted: boolean;
  registerFocusRef?: (id: string, node: unknown) => void;
}

export const CounterStrip = React.memo(({ id, category, count, currentCount, isCompleted, registerFocusRef }: Props) => {
  const { colors, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const target = targetOf(count);
  const known = isKnownCount(count);
  const onPress = useCountAction(id, category, count);

  return (
    <Pressable
      ref={(node) => registerFocusRef?.(id, node)}
      onPress={onPress}
      disabled={isCompleted}
      accessibilityRole="button"
      accessibilityLabel={isCompleted
        ? `ذكر مكتمل، ${formatCountArabic(currentCount, target, known)}`
        : `عدّ الذكر، ${formatCountArabic(currentCount, target, known)}`}
      accessibilityState={{ disabled: isCompleted }}
      style={({ pressed }) => [
        styles.strip,
        isCompleted && styles.stripDone,
        pressed && !isCompleted && { opacity: reduceMotion ? 0.9 : 0.85 },
      ]}
    >
      {isCompleted ? (
        <>
          <Ionicons accessible={false} name="checkmark-circle" size={24} color={colors.secondary} />
          <Text style={[styles.label, { color: colors.secondary }]} maxFontSizeMultiplier={1.3}>مكتمل</Text>
        </>
      ) : (
        <>
          <Text style={[styles.label, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>اضغط للعدّ:</Text>
          <Text style={[styles.count, { color: colors.primary }]} maxFontSizeMultiplier={1.3}>
            {known ? formatCountArabic(currentCount, target, known) : 'العدد غير محدد'}
          </Text>
        </>
      )}
    </Pressable>
  );
});
CounterStrip.displayName = 'CounterStrip';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  strip: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySurfaceSoft,
  },
  stripDone: { borderColor: colors.secondaryBorder, backgroundColor: colors.secondarySurface },
  count: {
    fontFamily: typography.fonts.uiBold,
    fontSize: 20,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  label: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm },
});
