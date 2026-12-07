// app/athkar/[category].tsx
import React, { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Share, Alert, Pressable, Platform, Modal } from 'react-native';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';
import { colors, spacing, radius, typography } from '@/constants/theme';
import { AthkarCard } from '@/components/features/AthkarCard';
import { ZekrEditModal } from '@/components/features/ZekrEditModal';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { getMergedAthkar, getTodayDateString } from '@/utils/athkarHelpers';
import type { ZekrWithProgress } from '@/types/athkar';

const FONT_SIZES = [20, 24, 28, 32, 36];

const AthkarScreen = () => {
  const { category } = useLocalSearchParams<{ category: string }>();
  const navigation   = useNavigation();
  const dailyProgress = useTasbeehStore((state) => state.dailyProgress);
  const lastResetDate = useTasbeehStore((state) => state.lastResetDate);
  const resetCategoryProgress = useTasbeehStore((state) => state.resetCategoryProgress);

  const customAthkar      = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar      = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar     = useCustomZekrStore((s) => s.deletedAthkar);
  const localFontOverrides = useCustomZekrStore((s) => s.localFontOverrides);
  const addCustomZekr     = useCustomZekrStore((s) => s.addCustomZekr);
  const editZekr          = useCustomZekrStore((s) => s.editZekr);
  const deleteZekr        = useCustomZekrStore((s) => s.deleteZekr);
  const setLocalFontSize  = useCustomZekrStore((s) => s.setLocalFontSize);
  const resetCategoryCustomizations = useCustomZekrStore((s) => s.resetCategoryCustomizations);

  const [selectedZekrId, setSelectedZekrId] = useState<string | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [isAddMode, setIsAddMode] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [hasTriggeredCompletion, setHasTriggeredCompletion] = useState(false);

  const markCategoryComplete = useStreakStore((s) => s.markCategoryComplete);
  const addToTotalCount = useStreakStore((s) => s.addToTotalCount);
  // بيانات الذكر المحفوظة للتعديل — نحفظها قبل إغلاق الـ Bottom Sheet
  const [editingZekrData, setEditingZekrData] = useState<{
    id: string; zekr: string; description: string; reference: string;
  } | null>(null);

  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['48%'], []);

  const decodedCategory = useMemo(
    () => decodeURIComponent(category ?? ''),
    [category]
  );

  useEffect(() => {
    if (decodedCategory) {
      navigation.setOptions({ title: decodedCategory });
    }
  }, [decodedCategory, navigation]);

  const moveZekr          = usePreferenceStore((s) => s.moveZekr);
  const customOrders      = usePreferenceStore((s) => s.customOrders[decodedCategory]);
  const resetCategoryPreferences = usePreferenceStore((s) => s.resetCategoryPreferences);

  const athkarList = useMemo(
    () => getMergedAthkar(
      decodedCategory,
      dailyProgress,
      { customAthkar, editedAthkar, deletedAthkar }
    ),
    [decodedCategory, dailyProgress, customAthkar, editedAthkar, deletedAthkar, customOrders]
  );

  const completedCount = useMemo(
    () => athkarList.filter((z) => z.isCompleted).length,
    [athkarList]
  );

  const completionRatio = useMemo(
    () => athkarList.length > 0 ? completedCount / athkarList.length : 0,
    [completedCount, athkarList.length]
  );

  // ─── فحص الجلسة السابقة تمت إزالته — المنطق انتقل إلى CategoryCard ───

  const allCompleted = completedCount === athkarList.length && athkarList.length > 0;

  // ─── ربط إتمام الفئة مع نظام السلسلة ───────────────────────
  const completionPercentage = Math.round(completionRatio * 100);
  useEffect(() => {
    if (completionPercentage === 100 && !hasTriggeredCompletion) {
      const today = getTodayString();
      if (decodedCategory === 'أذكار الصباح') {
        markCategoryComplete('morning', today);
      } else if (decodedCategory === 'أذكار المساء') {
        markCategoryComplete('evening', today);
      } else if (decodedCategory === 'أذكار النوم') {
        markCategoryComplete('sleep', today);
      }
      setHasTriggeredCompletion(true);
    }
  }, [completionPercentage, hasTriggeredCompletion, decodedCategory, markCategoryComplete]);

  // ─── فتح Bottom Sheet إدارة الذكر ─────────────────────────
  const handleManage = useCallback((zekrId: string) => {
    setSelectedZekrId(zekrId);
    setShowFontPicker(false);
    bottomSheetRef.current?.expand();
  }, []);

  const closeSheet = useCallback(() => {
    bottomSheetRef.current?.close();
    setSelectedZekrId(null);
    setShowFontPicker(false);
  }, []);

  // ─── المشاركة ─────────────────────────────────────────────
  const handleShare = useCallback(async () => {
    const zekr = athkarList.find((z) => z.id === selectedZekrId);
    if (!zekr) return;
    closeSheet();

    const message = [
      zekr.zekr,
      '',
      zekr.description ? `الفضل: ${zekr.description}` : '',
      zekr.reference   ? `المرجع: ${zekr.reference}`  : '',
      '',
      '📿 من تطبيق أذكار المسلم',
    ].filter(Boolean).join('\n');

    await Share.share({ message });
  }, [selectedZekrId, athkarList, closeSheet]);

  // ─── فتح التعديل ──────────────────────────────────────────
  const handleEdit = useCallback(() => {
    const zekr = athkarList.find((z) => z.id === selectedZekrId);
    if (!zekr) return;
    setEditingZekrData({
      id:          zekr.id,
      zekr:        zekr.zekr,
      description: zekr.description ?? '',
      reference:   zekr.reference   ?? '',
    });
    setIsAddMode(false);
    setEditModalVisible(true);
    closeSheet();
  }, [athkarList, selectedZekrId, closeSheet]);

  // ─── الحذف مع تأكيد ───────────────────────────────────────
  const handleDelete = useCallback(() => {
    const zekrIdToDel = selectedZekrId;
    closeSheet();
    if (!zekrIdToDel) return;

    setTimeout(() => {
      if (Platform.OS === 'web') {
        if (window.confirm('هل أنت متأكد من حذف الذكر؟ يمكنك استعادته لاحقاً من الإعدادات')) {
          deleteZekr(zekrIdToDel);
        }
      } else {
        Alert.alert(
          'حذف الذكر',
          'هل أنت متأكد؟ يمكنك استعادته لاحقاً من الإعدادات',
          [
            { text: 'إلغاء', style: 'cancel' },
            {
              text: 'حذف',
              style: 'destructive',
              onPress: () => deleteZekr(zekrIdToDel),
            },
          ]
        );
      }
    }, 150);
  }, [closeSheet, selectedZekrId, deleteZekr]);

  // ─── نقل للأعلى والأسفل ───────────────────────────────────
  const handleMoveUp = useCallback(() => {
    if (!selectedZekrId) return;
    const fullListIds = athkarList.map(z => z.id);
    moveZekr(decodedCategory, selectedZekrId, 'up', fullListIds);
  }, [selectedZekrId, decodedCategory, athkarList, moveZekr]);

  const handleMoveDown = useCallback(() => {
    if (!selectedZekrId) return;
    const fullListIds = athkarList.map(z => z.id);
    moveZekr(decodedCategory, selectedZekrId, 'down', fullListIds);
  }, [selectedZekrId, decodedCategory, athkarList, moveZekr]);

  // ─── حفظ التعديل / الإضافة ────────────────────────────────
  const handleSaveZekr = useCallback((data: { zekr: string; description: string; reference: string; count: number }) => {
    if (isAddMode) {
      addCustomZekr(decodedCategory, {
        zekr: data.zekr,
        description: data.description,
        reference: data.reference,
        count: data.count,
        search: decodedCategory,
      });
    } else if (editingZekrData) {
      editZekr(editingZekrData.id, data);
    }
  }, [isAddMode, editingZekrData, addCustomZekr, editZekr, decodedCategory]);

  const handleResetCategoryCustomizations = useCallback(() => {
    if (Platform.OS === 'web') {
      if (window.confirm('هل تريد استعادة الوضع الافتراضي لهذه الفئة؟ سيتم حذف جميع التعديلات والإضافات وترتيب الأذكار وحجم الخط المخصص لهذه الفئة.')) {
        resetCategoryCustomizations(decodedCategory);
        resetCategoryPreferences(decodedCategory);
      }
    } else {
      Alert.alert(
        'استعادة الوضع الافتراضي',
        'هل تريد استعادة الوضع الافتراضي لهذه الفئة؟ سيتم حذف جميع التعديلات والإضافات وترتيب الأذكار وحجم الخط المخصص لهذه الفئة.',
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'استعادة',
            style: 'destructive',
            onPress: () => {
              resetCategoryCustomizations(decodedCategory);
              resetCategoryPreferences(decodedCategory);
            },
          },
        ]
      );
    }
  }, [decodedCategory, resetCategoryCustomizations, resetCategoryPreferences]);

  const renderItem = useCallback(
    ({ item }: { item: ZekrWithProgress }) => (
      <AthkarCard
        zekr={item}
        onManage={handleManage}
        localFontSize={localFontOverrides[item.id]}
      />
    ),
    [handleManage, localFontOverrides]
  );

  const keyExtractor = useCallback((item: ZekrWithProgress) => item.id, []);

  if (!decodedCategory || athkarList.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>لا توجد أذكار في هذه الفئة</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <FlashList
        data={athkarList}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Pressable
                  onPress={() => { setIsAddMode(true); setSelectedZekrId(null); setEditModalVisible(true); }}
                  style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
                  accessibilityLabel="إضافة ذكر جديد"
                >
                  <Ionicons name="add-circle-outline" size={28} color={colors.primary} />
                </Pressable>
                <Pressable
                  onPress={handleResetCategoryCustomizations}
                  style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
                  accessibilityLabel="استعادة الافتراضي للفئة"
                >
                  <Ionicons name="refresh-outline" size={26} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={styles.progressText}>
                {completedCount} / {athkarList.length} مكتمل
              </Text>
            </View>
            {allCompleted && (
              <View style={styles.completedBanner}>
                <Text style={styles.completedText}>ما شاء الله، أتممت هذا الورد</Text>
              </View>
            )}
          </View>
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        extraData={{ dailyProgress, localFontOverrides }}
      />

      {/* ─── ZekrEditModal ─────────────────────────────── */}
      <ZekrEditModal
        visible={editModalVisible}
        editMode={!isAddMode}
        initialData={isAddMode ? undefined : (editingZekrData ?? undefined)}
        onClose={() => {
          setEditModalVisible(false);
          if (!isAddMode) setEditingZekrData(null);
        }}
        onSave={handleSaveZekr}
      />


      {/* ─── Bottom Sheet إدارة الذكر ─────────────────── */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={styles.sheetBackground}
        handleIndicatorStyle={styles.sheetIndicator}
        onClose={() => { setSelectedZekrId(null); setShowFontPicker(false); }}
      >
        <BottomSheetView style={styles.sheetContent}>
          <Text style={styles.sheetTitle}>إدارة الذكر</Text>

          {/* مشاركة */}
          <SheetRow icon="share-social-outline" label="مشاركة الذكر" onPress={handleShare} />

          {/* نقل للأعلى */}
          <SheetRow icon="arrow-up-outline" label="نقل للأعلى" onPress={handleMoveUp} />

          {/* نقل للأسفل */}
          <SheetRow icon="arrow-down-outline" label="نقل للأسفل" onPress={handleMoveDown} />

          {/* تعديل */}
          <SheetRow icon="create-outline" label="تعديل الذكر" onPress={handleEdit} />

          {/* حجم الخط */}
          <SheetRow
            icon="text-outline"
            label="حجم الخط لهذا الذكر"
            onPress={() => setShowFontPicker((v) => !v)}
          />
          {showFontPicker && selectedZekrId && (
            <View style={styles.fontPillRow}>
              {FONT_SIZES.map((size) => {
                const active = (localFontOverrides[selectedZekrId] ?? 0) === size;
                return (
                  <Pressable
                    key={size}
                    onPress={() => setLocalFontSize(selectedZekrId, size)}
                    style={[styles.fontPill, active && styles.fontPillActive]}
                  >
                    <Text style={[styles.fontPillText, active && styles.fontPillTextActive]}>
                      {size}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* حذف */}
          <SheetRow icon="trash-outline" label="حذف الذكر" onPress={handleDelete} danger />
        </BottomSheetView>
      </BottomSheet>

    </SafeAreaView>
  );
};

// ─── SheetRow — صف قابل للضغط في Bottom Sheet ────────────────
interface SheetRowProps {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
}
const SheetRow: React.FC<SheetRowProps> = ({ icon, label, onPress, danger }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: 'rgba(255,255,255,0.08)' }]}
  >
    <Ionicons
      name={icon as never}
      size={22}
      color={danger ? '#F87171' : colors.textSecondary}
      style={styles.sheetRowIcon}
    />
    <Text style={[styles.sheetRowLabel, danger && { color: '#F87171' }]}>{label}</Text>
  </Pressable>
);

export default AthkarScreen;

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.background },
  header:       { paddingBottom: spacing.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  addBtn: { padding: spacing.xs },
  progressText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  completedBanner: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.secondary,
    marginBottom: spacing.md,
  },
  completedText: {
    fontFamily: typography.fonts.uiBold,
    color: '#10B981',
    fontSize: typography.sizes.base,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resumeModalContainer: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: 24,
    width: '85%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceHighlight,
  },
  resumeModalTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  resumeModalText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  resumeModalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
  },
  resumeModalButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  resumeModalButtonCancel: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.surfaceHighlight,
  },
  resumeModalButtonConfirm: {
    backgroundColor: colors.primary,
  },
  resumeModalButtonText: {
    fontFamily: typography.fonts.uiBold,
    color: '#000',
    fontSize: typography.sizes.base,
  },
  resumeModalButtonTextCancel: {
    fontFamily: typography.fonts.uiBold,
    color: colors.textSecondary,
    fontSize: typography.sizes.base,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
  },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // ─── Bottom Sheet ─────────────────────────────────────────
  sheetBackground: {
    backgroundColor: 'rgba(10, 15, 30, 0.97)',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  sheetIndicator: {
    backgroundColor: colors.textSecondary,
    width: 40,
  },
  sheetContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  sheetTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    textAlign: 'right',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    marginBottom: spacing.sm,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  sheetRowIcon: { marginLeft: spacing.md },
  sheetRowLabel: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  // ─── Font Pill ────────────────────────────────────────────
  fontPillRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  fontPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: colors.surface,
  },
  fontPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  fontPillText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  fontPillTextActive: {
    color: '#04080F',
  },
});
