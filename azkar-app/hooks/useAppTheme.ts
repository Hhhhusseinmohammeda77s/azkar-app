import { useMemo } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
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

export const useAppTheme = () => {
  const mode = useSettingsStore((state) => state.themeMode);
  const systemReduceMotion = useReducedMotion();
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
      reduceMotion,
      athkarFontSizeAdjustment,
      colors,
      glows,
      glassStyles,
      createStyles,
    };
  }, [mode, moment, quietNight, systemReduceMotion]);
};
