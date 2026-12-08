import { useMemo } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { getColors, getGlows, type Colors } from '@/constants/theme';
import { createGlassStyles } from '@/utils/glassStyles';
import { useSettingsStore } from '@/store/useSettingsStore';

type AnyStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export const useAppTheme = () => {
  const mode = useSettingsStore((state) => state.themeMode);

  return useMemo(() => {
    const colors = getColors(mode);
    const glows = getGlows(mode);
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

    return { mode, colors, glows, glassStyles, createStyles };
  }, [mode]);
};
