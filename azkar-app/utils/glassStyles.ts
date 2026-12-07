import { StyleSheet } from 'react-native';
import { colors, radius } from '@/constants/theme';

export const glassStyles = StyleSheet.create({
  glassPanel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radius.md,
    boxShadow: '0px 8px 16px rgba(0, 0, 0, 0.4)',
    elevation: 4,
  },
  glassPanelLg: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radius.lg,
    boxShadow: '0px 12px 24px rgba(0, 0, 0, 0.5)',
    elevation: 6,
  },
});
