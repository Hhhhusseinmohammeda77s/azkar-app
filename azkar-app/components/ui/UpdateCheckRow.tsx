// components/ui/UpdateCheckRow.tsx
// صف الفحص اليدوي للتحديثات الهوائية

import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import type { UpdateStatus } from '@/hooks/useUpdates';

interface UpdateCheckRowProps {
  status: UpdateStatus;
  /** Diagnostic message of the last failed check/apply; shown only on error. */
  errorMessage?: string | null;
  onPress: () => Promise<void>;
}

const STATUS_LABELS: Record<UpdateStatus, string> = {
  unavailable: 'غير متاح في وضع التطوير',
  idle: 'اضغط للبحث عن تحديث',
  checking: 'جارٍ التحقق من التحديثات…',
  upToDate: 'التطبيق محدث',
  available: 'تحديث جاهز — اضغط للتطبيق وإعادة التشغيل',
  downloading: 'جارٍ تنزيل التحديث…',
  reloading: 'جارٍ تطبيق التحديث وإعادة التشغيل…',
  error: 'تعذر التحقق من التحديث — اضغط لإعادة المحاولة',
};

const UpdateCheckRow: React.FC<UpdateCheckRowProps> = React.memo(({ status, errorMessage, onPress }) => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const isLoading = status === 'checking' || status === 'downloading' || status === 'reloading';
  const isDisabled = status === 'unavailable' || isLoading;
  const isAvailable = status === 'available';
  const statusColor = status === 'error' ? colors.danger : isAvailable || status === 'upToDate' ? colors.primary : colors.textSecondary;
  const iconName = status === 'error' ? 'alert-circle-outline' : isAvailable ? 'download-outline' : 'cloud-download-outline';

  return (
    <Pressable
      style={({ pressed }) => [
        glassStyles.glassPanel,
        styles.row,
        isAvailable && styles.readyRow,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={`التحقق من التحديثات: ${STATUS_LABELS[status]}`}
      accessibilityHint={isDisabled ? undefined : isAvailable ? 'ينزل التحديث ثم يعيد تشغيل التطبيق' : 'يبحث عن تحديث جديد للتطبيق'}
      accessibilityState={{ disabled: isDisabled, busy: isLoading }}
    >
      <View style={styles.titleContainer}>
        {isLoading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Ionicons accessible={false} name={iconName} size={22} color={statusColor} />
        )}
        <Text style={styles.title}>التحقق من التحديثات</Text>
      </View>
      <View style={styles.statusContainer}>
        <Text style={[styles.status, { color: statusColor }]}>
          {STATUS_LABELS[status]}
        </Text>
        {!isLoading && status !== 'unavailable' && (
          <Ionicons accessible={false}
            name={isAvailable ? 'refresh-outline' : 'chevron-back-outline'}
            size={18}
            color={colors.textSecondary}
          />
        )}
      </View>
      {status === 'error' && errorMessage ? (
        <Text style={styles.errorDetail} numberOfLines={3}>
          {errorMessage}
        </Text>
      ) : null}
    </Pressable>
  );
});

UpdateCheckRow.displayName = 'UpdateCheckRow';

export default UpdateCheckRow;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  row: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  readyRow: {
    borderColor: colors.primary,
  },
  pressed: {
    backgroundColor: colors.surfaceHighlight,
  },
  disabled: {
    opacity: 0.7,
  },
  titleContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  statusContainer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  status: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  errorDetail: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    color: colors.dangerText,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
});
