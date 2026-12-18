import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  getMomentColors,
  getMomentGlows,
  type Colors,
} from '@/constants/theme';
import { createGlassStyles } from '@/utils/glassStyles';
import { useSettingsStore } from '@/store/useSettingsStore';
import { getCurrentMoment, useMomentClock, useMomentSettings } from '@/utils/moments';

type AnyStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

// RN scales fontSize AND explicit lineHeight with the system font scale
// (Android TextAttributeProps uses SP units when allowFontScaling is on), so
// lineHeight must NOT be multiplied manually — that double-scales (review R1).
// fontScale is exposed only for layout adaptations (wrapping, growing bars).
export const useAppTheme = () => {
  const mode = useSettingsStore((state) => state.themeMode);
  const systemReduceMotion = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const { nightModeOverride } = useMomentSettings();
  const now = useMomentClock();
  const moment = getCurrentMoment(now);
  const quietNight = moment === 'night' && nightModeOverride === true;

  return useMemo(() => {
    const colors = getMomentColors(moment, mode, quietNight);
    const glows = getMomentGlows(moment, mode);
    const glassStyles = createGlassStyles(colors);
    const styleCache = new WeakMap<object, unknown>();
    const createStyles = <T>(factory: (palette: Colors) => T): T => {
      const cacheKey = factory as object;
      let styles = styleCache.get(cacheKey);
      if (!styles) {
        styles = StyleSheet.create(factory(colors) as unknown as AnyStyles);
        styleCache.set(cacheKey, styles);
      }
      return styles as T;
    };

    // Night always disables decorative motion. Elsewhere, follow the OS setting.
    const reduceMotion = moment === 'night' || systemReduceMotion;
    // The reading screen can opt into this extra step only in quiet night mode.
    const athkarFontSizeAdjustment = quietNight ? 4 : 0;

    return {
      mode: moment === 'night' ? 'dark' : mode,
      baseMode: mode,
      moment,
      quietNight,
      fontScale,
      reduceMotion,
      athkarFontSizeAdjustment,
      colors,
      glows,
      glassStyles,
      createStyles,
    };
  }, [mode, moment, quietNight, systemReduceMotion, fontScale]);
};
