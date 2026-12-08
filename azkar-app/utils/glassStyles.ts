import { StyleSheet } from 'react-native';
import { colors, radius, type Colors } from '@/constants/theme';

export const createGlassStyles = (palette: Colors) => StyleSheet.create({
  glassPanel: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.surfaceBorder,
    borderRadius: radius.md,
    boxShadow: palette.glassShadow,
    elevation: 4,
  },
  glassPanelLg: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.surfaceBorder,
    borderRadius: radius.lg,
    boxShadow: palette.glassShadowLarge,
    elevation: 6,
  },
});

// The original dark styles remain available outside React components.
export const glassStyles = createGlassStyles(colors);
