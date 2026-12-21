// components/reader/ViewModeSheet.tsx — لوحة تبديل: اسم + وصف سلوكي + معاينة مصغرة
// تحترم reduceMotion، قابلة للتمرير عند ضيق الارتفاع، وبها إغلاق مرئي.
import React, { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, Modal, Platform, Pressable, ScrollView, Text, View, StyleSheet, findNodeHandle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { READER_MODES, type ReaderMode } from '@/utils/readerMode';

interface Props {
  visible: boolean;
  mode: ReaderMode;
  onSelect: (mode: ReaderMode) => void;
  onClose: () => void;
}

const Preview = ({ id, colors }: { id: ReaderMode; colors: Colors }) => {
  const line = { height: 4, borderRadius: 2, backgroundColor: colors.textSecondary, opacity: 0.55 } as const;
  if (id === 'safha') {
    return (
      <View style={{ gap: 4, width: 52 }}>
        <View style={[line, { width: 52 }]} /><View style={[line, { width: 40 }]} />
        <View style={{ height: 10, borderRadius: 3, backgroundColor: colors.primarySurfaceStrong, borderWidth: 1, borderColor: colors.primaryBorder }} />
        <View style={[line, { width: 48 }]} /><View style={[line, { width: 34 }]} />
      </View>
    );
  }
  if (id === 'mihrab') {
    return (
      <View style={{ gap: 5, width: 52, alignItems: 'center' }}>
        <View style={[line, { width: 44 }]} /><View style={[line, { width: 52 }]} /><View style={[line, { width: 36 }]} />
        <View style={{ height: 12, width: 44, borderRadius: 6, backgroundColor: colors.primary }} />
      </View>
    );
  }
  return (
    <View style={{ width: 52, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.primaryBorder, backgroundColor: colors.primarySurfaceSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: typography.fonts.uiBold, fontSize: 16, color: colors.primary }}>٣٣</Text>
    </View>
  );
};

export const ViewModeSheet = React.memo(({ visible, mode, onSelect, onClose }: Props) => {
  const { colors, createStyles, reduceMotion } = useAppTheme();
  const styles = createStyles(createStylesFn);
  const insets = useSafeAreaInsets();
  const titleRef = useRef<Text>(null);
  const focusTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const clearFocusTimers = useCallback(() => {
    focusTimers.current.forEach(clearTimeout);
    focusTimers.current = [];
  }, []);
  // إدارة تركيز: عند اكتمال عرض اللوحة (onShow) ينتقل تركيز TalkBack
  // لعنوانها، مع إعادة محاولة إن لم تجهز العقدة بعد؛ الإغلاق/التفكيك يلغي.
  const focusTitle = useCallback(() => {
    clearFocusTimers();
    if (Platform.OS === 'web') return; // findNodeHandle غير مدعوم ويباً
    [0, 80, 240].forEach((delay) => {
      const timer = setTimeout(() => {
        if (!visibleRef.current) return;
        const node = findNodeHandle(titleRef.current);
        if (node) {
          AccessibilityInfo.setAccessibilityFocus(node);
          clearFocusTimers();
        }
      }, delay);
      focusTimers.current.push(timer);
    });
  }, [clearFocusTimers]);
  useEffect(() => {
    if (!visible) clearFocusTimers();
  }, [visible, clearFocusTimers]);
  useEffect(() => clearFocusTimers, [clearFocusTimers]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onShow={focusTitle}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {/* الخلفية شقيق خلفي لا يلتف حول اللوحة، فلا يربك ترتيب TalkBack */}
        {/* خلفية إغلاق بصرية فقط: زر × المرئي هو محطة TalkBack الوحيدة للإغلاق */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        />
        <View
          style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}
          accessibilityViewIsModal
          importantForAccessibility="yes"
        >
          <View style={styles.titleRow}>
            <Text ref={titleRef} style={styles.title} accessibilityRole="header">طريقة العرض</Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="إغلاق"
            >
              <Ionicons accessible={false} name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>العدّ محفوظ، والموضع يُستأنف من نفس الذكر</Text>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={true}
          >
            {READER_MODES.map((item) => {
              const selected = item.id === mode;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onSelect(item.id)}
                  style={({ pressed }) => [styles.card, selected && styles.cardSelected, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.name}: ${item.behavior}${selected ? '، الوضع الحالي' : ''}`}
                >
                  <View accessible={false} importantForAccessibility="no-hide-descendants">
                    <Preview id={item.id} colors={colors} />
                  </View>
                  <View style={styles.cardText}>
                    <Text style={styles.cardName}>{item.name}</Text>
                    <Text style={styles.cardBehavior}>{item.behavior}</Text>
                  </View>
                  {selected && <Ionicons accessible={false} name="checkmark-circle" size={24} color={colors.primary} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});
ViewModeSheet.displayName = 'ViewModeSheet';

const createStylesFn = (colors: Colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.sheetBackground,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.md,
    maxHeight: '92%',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.lg, color: colors.textPrimary, textAlign: 'auto' },
  closeBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  subtitle: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, color: colors.textSecondary, textAlign: 'auto', marginBottom: spacing.sm },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: spacing.sm, paddingBottom: spacing.xs },
  card: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
    backgroundColor: colors.surface,
  },
  cardSelected: { borderColor: colors.primary, backgroundColor: colors.primarySurfaceSoft },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  cardName: { fontFamily: typography.fonts.uiBold, fontSize: typography.sizes.base, color: colors.textPrimary, textAlign: 'auto' },
  cardBehavior: { fontFamily: typography.fonts.ui, fontSize: typography.sizes.sm, lineHeight: 20, color: colors.textSecondary, textAlign: 'auto' },
});
