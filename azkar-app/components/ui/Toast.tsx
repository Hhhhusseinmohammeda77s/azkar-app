import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

export type ToastVariant = 'success' | 'error' | 'undo';

export interface ToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
  variant?: ToastVariant;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
}

interface ActiveToast extends ToastOptions {
  id: number;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const DEFAULT_DURATION_MS = 4000;

export function ToastProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextIdRef = useRef(0);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = ++nextIdRef.current;
    setToast({ ...options, id });
    timerRef.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      timerRef.current = null;
    }, options.durationMs ?? DEFAULT_DURATION_MS);
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);
  const variant = toast?.variant ?? (toast?.actionLabel ? 'undo' : 'success');
  const icon = variant === 'error'
    ? 'alert-circle-outline'
    : variant === 'undo'
      ? 'arrow-undo-outline'
      : 'checkmark-circle-outline';
  const accentColor = variant === 'error' ? colors.dangerText : colors.primary;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <View
          pointerEvents="box-none"
          style={[styles.host, { bottom: Math.max(insets.bottom, spacing.md) }]}
        >
          <View
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            style={[
              styles.toast,
              {
                backgroundColor: colors.dialogBackground,
                borderColor: variant === 'error' ? colors.dangerBorder : colors.primaryBorder,
              },
            ]}
          >
            <Ionicons name={icon} size={22} color={accentColor} accessible={false} />
            <Text style={[styles.message, { color: colors.textPrimary }]}>
              {toast.message}
            </Text>
            {toast.actionLabel && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toast.actionLabel}
                onPress={() => {
                  const action = toast.onAction;
                  dismiss();
                  action?.();
                }}
                style={({ pressed }) => [
                  styles.action,
                  { backgroundColor: colors.primarySurface },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.actionText, { color: colors.primary }]}>
                  {toast.actionLabel}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  toast: {
    width: '100%',
    maxWidth: 560,
    minHeight: 56,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  message: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    textAlign: 'auto',
  },
  action: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  actionText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
  },
  pressed: {
    opacity: 0.7,
  },
});
