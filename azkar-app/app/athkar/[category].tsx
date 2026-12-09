// app/athkar/[category].tsx
import React, { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Share, Alert, Pressable, Platform } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';
import { spacing, radius, typography, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { AthkarCard } from '@/components/features/AthkarCard';
import { ZekrEditModal } from '@/components/features/ZekrEditModal';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useCustomZekrStore } from '@/store/useCustomZekrStore';
import { useToast } from '@/components/ui/Toast';
import { usePreferenceStore } from '@/store/usePreferenceStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useStreakStore, getTodayString } from '@/store/useStreakStore';
import { getMergedAthkar } from '@/utils/athkarHelpers';
import { normalizeArabic } from '@/utils/searchHelpers';
import type { ZekrWithProgress } from '@/types/athkar';

const FONT_SIZES = [20, 24, 28, 32, 36];

const AthkarScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { category, highlight } = useLocalSearchParams<{ category: string; highlight?: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const goHome = useCallback(() => router.replace('/(tabs)'), [router]);
  const dailyProgress = useTasbeehStore((state) => state.dailyProgress);
  const incrementCount = useTasbeehStore((s) => s.incrementCount);
  const globalSize = useSettingsStore((s) => s.athkarFontSize);

  const customAthkar      = useCustomZekrStore((s) => s.customAthkar);
  const editedAthkar      = useCustomZekrStore((s) => s.editedAthkar);
  const deletedAthkar     = useCustomZekrStore((s) => s.deletedAthkar);
  const localFontOverrides = useCustomZekrStore((s) => s.localFontOverrides);
  const addCustomZekr     = useCustomZekrStore((s) => s.addCustomZekr);
  const editZekr          = useCustomZekrStore((s) => s.editZekr);
  const deleteZekr        = useCustomZekrStore((s) => s.deleteZekr);
  const restoreZekr       = useCustomZekrStore((s) => s.restoreZekr);
  const { showToast }     = useToast();
  const setLocalFontSize  = useCustomZekrStore((s) => s.setLocalFontSize);
  const clearLocalFontSize = useCustomZekrStore((s) => s.clearLocalFontSize);
  const resetCategoryCustomizations = useCustomZekrStore((s) => s.resetCategoryCustomizations);

  const [selectedZekrId, setSelectedZekrId] = useState<string | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [isAddMode, setIsAddMode] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [markedKey, setMarkedKey] = useState<string | null>(null);
  const markCategoryComplete = useStreakStore((s) => s.markCategoryComplete);
  const [editingZekrData, setEditingZekrData] = useState<{
    id: string; zekr: string; description: string; reference: string; count: number;
  } | null>(null);

  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['48%'], []);
  const flashListRef = useRef<React.ComponentRef<typeof FlashList<ZekrWithProgress>>>(null);
  const [listLoaded, setListLoaded] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const manualScroll = useRef(false);
  const [barHeight, setBarHeight] = useState(48);

  const checkAndResetIfNewDay = useTasbeehStore((s) => s.checkAndResetIfNewDay);
  useFocusEffect(useCallback(() => {
    checkAndResetIfNewDay();
  }, [checkAndResetIfNewDay]));

  const decodedCategory = useMemo(() => {
    const routeCategory = Array.isArray(category) ? category[0] : category;
    if (!routeCategory) return '';
    try {
      return decodeURIComponent(routeCategory);
    } catch {
      return routeCategory;
    }
  }, [category]);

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

  const allCompleted = completedCount === athkarList.length && athkarList.length > 0;
  const firstIncompleteIndex = athkarList.findIndex((z) => !z.isCompleted);
  const firstIncomplete = athkarList[firstIncompleteIndex];
  const highlightIndex = useMemo(() => {
    if (typeof highlight !== 'string' || !highlight) return -1;
    const target = normalizeArabic(highlight);
    return athkarList.findIndex((item) => normalizeArabic(item.id) === target);
  }, [athkarList, highlight]);
  const matchId = athkarList[highlightIndex]?.id;

  const scrollApproximately = useCallback(async (index: number) => {
    const list = flashListRef.current;
    if (!list || index < 0) return;
    manualScroll.current = false;
    try {
      await list.scrollToIndex({ index, viewPosition: 0.1, animated: true });
    } catch {
      if (list === flashListRef.current && !manualScroll.current && navigation.isFocused()) {
        list.scrollToOffset({ offset: index * 240, animated: true });
      }
    }
  }, [navigation]);

  useFocusEffect(useCallback(() => {
    if (listLoaded && matchId !== undefined) {
      setHighlightedId(matchId);
      void scrollApproximately(highlightIndex);
    }
    return () => setHighlightedId(null);
  }, [decodedCategory, highlight, listLoaded, matchId, highlightIndex, scrollApproximately]));

  // ─── ربط إتمام الفئة مع نظام السلسلة ───────────────────────
  useEffect(() => {
    if (!allCompleted) return;
    const today = getTodayString();
    const key = `${decodedCategory}|${today}`;
    if (markedKey === key) return;
    if (decodedCategory === 'أذكار الصباح') {
      markCategoryComplete('morning', today);
    } else if (decodedCategory === 'أذكار المساء') {
      markCategoryComplete('evening', today);
    } else if (decodedCategory === 'أذكار النوم') {
      markCategoryComplete('sleep', today);
    }
    setMarkedKey(key);
  }, [allCompleted, decodedCategory, markedKey, markCategoryComplete]);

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

  const handleShare = useCallback(async () => {
    const zekr = athkarList.find((z) => z.id === selectedZekrId);
    if (!zekr) return;
    closeSheet();

    const message = [
      zekr.zekr,
      '',
      ...(zekr.description ? [`الفضل: ${zekr.description}`] : []),
      ...(zekr.reference ? [`المرجع: ${zekr.reference}`] : []),
      '',
      '📿 من تطبيق أذكار المسلم',
    ].join('\n');

    try {
      await Share.share({ message });
    } catch {
      Alert.alert('تعذرت المشاركة', 'حاول مرة أخرى.');
    }
  }, [selectedZekrId, athkarList, closeSheet]);

  const handleEdit = useCallback(() => {
    const zekr = athkarList.find((z) => z.id === selectedZekrId);
    if (!zekr) return;
    setEditingZekrData({
      id:          zekr.id,
      zekr:        zekr.zekr,
      description: zekr.description ?? '',
      reference:   zekr.reference   ?? '',
      // عدد غير معروف: حقل التعديل يبدأ من 1 (سلوك النافذة نفسه).
      count:       typeof zekr.count === 'number' ? zekr.count : 1,
    });
    setIsAddMode(false);
    setEditModalVisible(true);
    closeSheet();
  }, [athkarList, selectedZekrId, closeSheet]);

  const handleDelete = useCallback(() => {
    const zekrIdToDel = selectedZekrId;
    closeSheet();
    if (!zekrIdToDel) return;

    const isCustom = zekrIdToDel.startsWith('custom-');
    const restoreNote = isCustom
      ? 'يمكنك التراجع عنه خلال 5 ثوانٍ بعد الحذف.'
      : 'يمكنك استعادته لاحقاً من الإعدادات.';

    const confirmDelete = () => {
      deleteZekr(zekrIdToDel);
      // Wave 3: soft-delete + 5s undo via Toast (restores the record + today's count).
      showToast({
        message: 'تم حذف الذكر',
        actionLabel: 'تراجع',
        onAction: () => restoreZekr(zekrIdToDel),
        durationMs: 5000,
        variant: 'undo',
      });
    };
    setTimeout(() => {
      if (Platform.OS === 'web') {
        if (window.confirm(`هل أنت متأكد من حذف الذكر؟ ${restoreNote}`)) {
          confirmDelete();
        }
      } else {
        Alert.alert(
          'حذف الذكر',
          `هل أنت متأكد؟ ${restoreNote}`,
          [
            { text: 'إلغاء', style: 'cancel' },
            {
              text: 'حذف',
              style: 'destructive',
              onPress: confirmDelete,
            },
          ]
        );
      }
    }, 150);
  }, [closeSheet, selectedZekrId, deleteZekr, restoreZekr, showToast]);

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
        highlighted={highlightedId === item.id}
      />
    ),
    [handleManage, localFontOverrides, highlightedId]
  );

  const keyExtractor = useCallback((item: ZekrWithProgress) => item.id, []);
  const openAdd = () => {
    setIsAddMode(true);
    setSelectedZekrId(null);
    setEditModalVisible(true);
  };
  // BH2-02: "افتراضي" means NO override exists — not an override that happens
  // to equal the current global size (that froze the zekr when the global size changed).
  const defaultActive = selectedZekrId !== null &&
    localFontOverrides[selectedZekrId] === undefined;

  const categoryControls = (
    <View style={styles.headerRow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          onPress={openAdd}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
          accessibilityLabel="إضافة ذكر جديد"
          accessibilityRole="button"
        >
          <Ionicons accessible={false} name="add-circle-outline" size={28} color={colors.primary} />
        </Pressable>
        <Pressable
          onPress={handleResetCategoryCustomizations}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
          accessibilityLabel="استعادة الافتراضي للفئة"
          accessibilityRole="button"
        >
          <Ionicons accessible={false} name="refresh-outline" size={26} color={colors.textSecondary} />
        </Pressable>
      </View>
      <Text style={styles.progressText}>
        {completedCount} / {athkarList.length} مكتمل
      </Text>
    </View>
  );

  const editModal = (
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
  );

  if (!decodedCategory || athkarList.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.header}>{categoryControls}</View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>لا توجد أذكار هنا بعد</Text>
          <Pressable style={styles.homeButton} onPress={openAdd} accessibilityRole="button">
            <Text style={styles.homeButtonText}>إضافة ذكر جديد</Text>
          </Pressable>
          <Pressable style={styles.homeButton} onPress={goHome} accessibilityRole="button">
            <Text style={styles.homeButtonText}>العودة إلى الرئيسية</Text>
          </Pressable>
        </View>
        {editModal}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.header}>
        {categoryControls}
        {completedCount > 0 && !allCompleted && (
          <Pressable style={styles.actionButton} accessibilityRole="button"
            onPress={() => void scrollApproximately(firstIncompleteIndex)}>
            <Text style={styles.actionText}>متابعة من قرب موضع التوقف</Text>
          </Pressable>
        )}
        {allCompleted && (
          <View style={styles.completedBanner}>
            <Text style={styles.completedText}>ما شاء الله، أتممت هذا الورد</Text>
          </View>
        )}
      </View>
      <View style={styles.listArea}>
        <FlashList
          ref={flashListRef}
          data={athkarList}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          onLoad={() => setListLoaded(true)}
          onScrollBeginDrag={() => { manualScroll.current = true; setHighlightedId(null); }}
          onScroll={() => { if (manualScroll.current && highlightedId !== null) setHighlightedId(null); }}
          contentContainerStyle={{ ...styles.listContent, paddingBottom: 120 + barHeight }}
          showsVerticalScrollIndicator={false}
          extraData={{ dailyProgress, localFontOverrides, highlightedId }}
        />
        {firstIncomplete && (
          <View style={styles.bottomBar} onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
            <Pressable style={styles.actionButton} accessibilityRole="button" onPress={() => {
              incrementCount(firstIncomplete.id, typeof firstIncomplete.count === 'number' && firstIncomplete.count > 0 ? firstIncomplete.count : 1);
            }}>
              <Text style={styles.actionText} numberOfLines={2}>
                احتساب الذكر التالي: {firstIncomplete.zekr.slice(0, 25)}{firstIncomplete.zekr.length > 25 ? '…' : ''}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
      {editModal}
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
          <SheetRow icon="share-social-outline" label="مشاركة الذكر" onPress={handleShare} />
          <SheetRow icon="arrow-up-outline" label="نقل للأعلى" onPress={handleMoveUp} />
          <SheetRow icon="arrow-down-outline" label="نقل للأسفل" onPress={handleMoveDown} />
          <SheetRow icon="create-outline" label="تعديل الذكر" onPress={handleEdit} />
          <SheetRow
            icon="text-outline"
            label="حجم الخط لهذا الذكر"
            onPress={() => setShowFontPicker((v) => !v)}
          />
          {showFontPicker && selectedZekrId && (
            <View style={styles.fontPillRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="استعادة حجم الخط الافتراضي لهذا الذكر"
                accessibilityState={{ selected: defaultActive }}
                onPress={() => clearLocalFontSize(selectedZekrId)}
                style={[styles.fontPill, defaultActive && styles.fontPillActive]}
              >
                <Text style={[styles.fontPillText, defaultActive && styles.fontPillTextActive]}>افتراضي</Text>
              </Pressable>
              {FONT_SIZES.map((size) => {
                const active = !defaultActive && localFontOverrides[selectedZekrId] === size;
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
          <SheetRow icon="trash-outline" label="حذف الذكر" onPress={handleDelete} danger />
        </BottomSheetView>
      </BottomSheet>
    </SafeAreaView>
  );
};

interface SheetRowProps {
  icon: string;
  label: string;
  onPress: () => void;
  danger?: boolean;
}
const SheetRow: React.FC<SheetRowProps> = ({ icon, label, onPress, danger }) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.neutralSurfacePressed }]}
    >
      <Ionicons accessible={false}
        name={icon as never}
        size={22}
        color={danger ? colors.dangerText : colors.textSecondary}
        style={styles.sheetRowIcon}
      />
      <Text style={[styles.sheetRowLabel, danger && { color: colors.dangerText }]}>{label}</Text>
    </Pressable>
  );
};

export default AthkarScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  addBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  progressText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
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
    color: colors.success,
    fontSize: typography.sizes.base,
  },
  listArea: { flex: 1 },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, minHeight: 48,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.background,
  },
  actionButton: {
    minHeight: 48, backgroundColor: colors.primary, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', padding: spacing.sm,
  },
  actionText: {
    color: colors.onAccent, fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base, textAlign: 'center',
  },
  homeButton: {
    minHeight: 48,
    justifyContent: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  homeButtonText: {
    color: colors.onAccent,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
  },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  sheetBackground: {
    backgroundColor: colors.sheetBackground,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
  },
  sheetIndicator: { backgroundColor: colors.textSecondary, width: 40 },
  sheetContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  sheetTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    textAlign: 'auto',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutralDivider,
    marginBottom: spacing.sm,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutralDividerSoft,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  sheetRowIcon: { marginLeft: spacing.md },
  sheetRowLabel: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  fontPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  fontPill: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.neutralBorderStrong,
    backgroundColor: colors.surface,
  },
  fontPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  fontPillText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  fontPillTextActive: { color: colors.onAccent },
});