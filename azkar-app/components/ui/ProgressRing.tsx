// components/ui/ProgressRing.tsx
// مؤشر دائري لإتمام الورد اليومي

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatArabicNumber } from '@/utils/arabicNumbers';

interface ProgressRingProps {
  progress: number; // 0 to 1
  size?: number;
  strokeWidth?: number;
  showPercentage?: boolean;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  progress,
  size = 60,
  strokeWidth = 5,
  showPercentage = true,
}) => {
  const { colors, glows, createStyles, fontScale } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const clampedProgress = useMemo(
    () => Math.min(Math.max(progress, 0), 1),
    [progress]
  );

  const isCompleted = clampedProgress >= 1;
  const ringSize = size * Math.max(1, fontScale);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedProgress);
  const progressColor = isCompleted ? colors.secondary : colors.primary;
  const percentage = Math.round(clampedProgress * 100);

  return (
    <View
      accessible={true}
      accessibilityRole="progressbar"
      accessibilityLabel="معدل الإتمام"
      accessibilityValue={{ min: 0, max: 100, now: percentage }}
      style={[
      styles.container,
      { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
      isCompleted ? glows.secondary : glows.primary,
      { borderWidth: 1.5, borderColor: progressColor } // Android glow fix
    ]}>
      <Svg width={ringSize} height={ringSize} viewBox={`0 0 ${size} ${size}`} style={styles.svg}>
        {/* الخلفية الدائرية */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.surfaceHighlight}
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        {/* مؤشر التقدم */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={progressColor}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {showPercentage && (
        <View style={styles.textContainer}>
          <Text
            style={[
              styles.percentageText,
              { color: progressColor },
            ]}
            accessible={true}
            accessibilityLabel={`${formatArabicNumber(percentage)} بالمئة مكتمل`}
          >
            ٪{formatArabicNumber(percentage)}
          </Text>
        </View>
      )}
    </View>
  );
};

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  svg: {
    position: 'absolute',
  },
  textContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  percentageText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    textAlign: 'auto',
  },
});
