// app/group/[groupId].tsx
// قائمة الفئات داخل المجموعة — مع دعم الفئات المخصصة الملحقة

import React, { useMemo, useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Alert, Platform, TextInput } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getGroupById, ATHKAR_GROUPS } from '@/constants/groups';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { pluralize } from '@/utils/pluralize';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import type { GroupId } from '@/constants/groups';

const GroupScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const goHome = useCallback(() => router.replace('/'), [router]);

  // Custom groups store for attached custom categories and builtin refs
  const customCategories = useCustomGroupsStore((s) => s.categories);
  const builtinGroupRefs = useCustomGroupsStore((s) => s.builtinGroupRefs);
  const getCustomCategoriesInGroup = useCustomGroupsStore((s) => s.getCustomCategoriesInGroup);
  const getBuiltinGroupRefs = useCustomGroupsStore((s) => s.getBuiltinGroupRefs);
  const getAllCategoriesInBuiltinGroup = useCustomGroupsStore((s) => s.getAllCategoriesInBuiltinGroup);
  const createCustomCategory = useCustomGroupsStore((s) => s.createCustomCategory);
  const renameCustomCategory = useCustomGroupsStore((s) => s.renameCustomCategory);
  const deleteCustomCategory = useCustomGroupsStore((s) => s.deleteCustomCategory);
  const addCategoryRef = useCustomGroupsStore((s) => s.addCategoryRef);
  const isBuiltinCategoryTitle = useCustomGroupsStore((s) => s.isBuiltinCategoryTitle);
  const isTitleUnique = useCustomGroupsStore((s) => s.isTitleUnique);

  const group = useMemo(
    () => getGroupById(groupId as GroupId),
    [groupId]
  );

  // Get custom categories attached to this built-in group
  const attachedCustomCategories = useMemo(
    () => getCustomCategoriesInGroup(groupId),
    // البيانات في التبعيات لا الدوال الثابتة وحدها، وإلا لا تتحدث القائمة.
    [getCustomCategoriesInGroup, groupId, customCategories]
  );

  // Get built-in refs for this group
  const builtinRefs = useMemo(
    () => getBuiltinGroupRefs(groupId),
    [getBuiltinGroupRefs, groupId, builtinGroupRefs]
  );

  // All categories in this built-in group (built-in + refs + custom)
  const allCategoriesInGroup = useMemo(
    () => getAllCategoriesInBuiltinGroup(groupId),
    [getAllCategoriesInBuiltinGroup, groupId, customCategories, builtinGroupRefs]
  );

  // Built-in category titles for "Add existing category" search
  const builtinCategoryTitles = useMemo(() => {
    const titles: string[] = [];
    for (const g of ATHKAR_GROUPS) {
      titles.push(...g.categories);
    }
    return titles;
  }, []);

  // Filter out already added categories (built-in + refs + custom)
  const availableBuiltinCategories = useMemo(
    () => builtinCategoryTitles.filter(
      title => !group?.categories.includes(title) &&
        !builtinRefs.includes(title) &&
        !attachedCustomCategories.some(c => c.title === title)
    ),
    [builtinCategoryTitles, group?.categories, builtinRefs, attachedCustomCategories]
  );

  // Assign screen title
  React.useEffect(() => {
    if (group) {
      navigation.setOptions({
        title: group.title,
      });
    }
  }, [group, navigation]);

  // State for modals
  const [showAddExistingModal, setShowAddExistingModal] = useState(false);
  const [showCreateCategoryModal, setShowCreateCategoryModal] = useState(false);
  const [showRenameCategoryModal, setShowRenameCategoryModal] = useState<{ id: string; title: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  // حقول مضبوطة: زر إنشاء/حفظ يقرأ المكتوب فعلًا.
  const [createCategoryTitle, setCreateCategoryTitle] = useState('');
  const [renameCategoryTitle, setRenameCategoryTitle] = useState('');
  React.useEffect(() => {
    if (showRenameCategoryModal) setRenameCategoryTitle(showRenameCategoryModal.title);
  }, [showRenameCategoryModal]);

  const filteredAvailableCategories = useMemo(
    () => availableBuiltinCategories.filter(title =>
      title.includes(searchQuery)
    ),
    [availableBuiltinCategories, searchQuery]
  );

  // Render item for FlashList (built-in categories)
  const renderBuiltinItem = useCallback(
    ({ item }: { item: string }) => (
      <CategoryCard
        category={item}
        groupColor={group?.color ?? colors.primary}
      />
    ),
    [group?.color, colors.primary]
  );

  // Render item for custom categories
  const renderCustomItem = useCallback(
    ({ item }: { item: typeof attachedCustomCategories[0] }) => (
      <CategoryCard
        category={item.title}
        groupColor={colors.primary}
        isCustom={true}
        onPress={() => router.push(`/athkar/${encodeURIComponent(item.title)}`)}
        onManage={() => handleManageCustomCategory(item.id, item.title)}
      />
    ),
    [colors.primary, router]
  );

  const keyExtractor = useCallback(
    (item: string, index: number) => `builtin-${item}-${index}`,
    []
  );

  const customKeyExtractor = useCallback(
    (item: typeof attachedCustomCategories[0], index: number) => `custom-${item.id}-${index}`,
    []
  );

  const handleManageCustomCategory = useCallback((categoryId: string, currentTitle: string) => {
    if (Platform.OS === 'web') {
      const action = window.prompt('اختر إجراء: ١=إعادة تسمية، ٢=حذف', '1')?.replace(/[١٢]/g, (d) => (d === '١' ? '1' : '2'));
      if (action === '1') {
        setShowRenameCategoryModal({ id: categoryId, title: currentTitle });
      } else if (action === '2') {
        handleDeleteCustomCategory(categoryId, currentTitle);
      }
    } else {
      Alert.alert(
        'إدارة الفئة',
        currentTitle,
        [
          { text: 'إلغاء', style: 'cancel' },
          {
            text: 'إعادة تسمية',
            onPress: () => setShowRenameCategoryModal({ id: categoryId, title: currentTitle }),
          },
          {
            text: 'حذف الفئة وأذكارها',
            style: 'destructive',
            onPress: () => handleDeleteCustomCategory(categoryId, currentTitle),
          },
        ]
      );
    }
  }, []);

  const handleDeleteCustomCategory = useCallback((categoryId: string, title: string) => {
    const message = `سيُحذف الفئة المخصصة "${title}" وأذكارها المضافة وتقدمها، ولا يمكن التراجع.`;

    const confirmDelete = () => {
      try {
        deleteCustomCategory(categoryId);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر الحذف');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(message)) confirmDelete();
    } else {
      Alert.alert('حذف الفئة المخصصة', message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حذف', style: 'destructive', onPress: confirmDelete },
      ]);
    }
  }, [deleteCustomCategory]);

  const handleRenameCategory = useCallback((categoryId: string, newTitle: string) => {
    if (!newTitle.trim()) return;
    if (newTitle.trim() === showRenameCategoryModal?.title) {
      setShowRenameCategoryModal(null);
      return;
    }
    {
      try {
        renameCustomCategory(categoryId, newTitle.trim());
        setShowRenameCategoryModal(null);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إعادة التسمية');
      }
    }
  }, [renameCustomCategory, showRenameCategoryModal?.title]);

  const handleAddExistingCategory = useCallback((title: string) => {
    if (!group) return;
    try {
      addCategoryRef(groupId, title);
      setShowAddExistingModal(false);
      setSearchQuery('');
    } catch (e) {
      Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر الإضافة');
    }
  }, [addCategoryRef, groupId, group]);

  const handleCreateCustomCategory = useCallback((title: string) => {
    if (!group || !title.trim()) return;
    try {
      createCustomCategory(groupId, title.trim());
      setCreateCategoryTitle('');
      setShowCreateCategoryModal(false);
    } catch (e) {
      Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إنشاء الفئة');
    }
  }, [createCustomCategory, groupId, group]);

  if (!group) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>المجموعة غير موجودة</Text>
          <Pressable style={styles.homeButton} onPress={goHome} accessibilityRole="button">
            <Text style={styles.homeButtonText}>العودة إلى الرئيسية</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const totalCategories = allCategoriesInGroup.length;
  const categoryLabel = pluralize(totalCategories, {
    one: 'فئة', two: 'فئتان', few: 'فئات', many: 'فئة',
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* عدد الفئات */}
      <View style={styles.headerInfo}>
        <Text style={styles.categoryCount}>{categoryLabel}</Text>
      </View>

      {/* قائمة الفئات المدمجة + المراجع */}
      <FlashList
        data={allCategoriesInGroup as unknown as string[]}
        renderItem={({ item }) => (
          <CategoryCard
            category={item}
            groupColor={group?.color ?? colors.primary}
            isCustom={!group?.categories.includes(item) && !builtinRefs.includes(item)}
            onPress={() => router.push(`/athkar/${encodeURIComponent(item)}`)}
            onManage={
              (!group?.categories.includes(item) && !builtinRefs.includes(item) &&
               attachedCustomCategories.some(c => c.title === item))
                ? () => handleManageCustomCategory(
                    attachedCustomCategories.find(c => c.title === item)!.id,
                    item
                  )
                : undefined
            }
          />
        )}
        keyExtractor={(item, index) => `all-${item}-${index}`}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
          <View style={styles.addCategorySection}>
            <Pressable
              onPress={() => setShowAddExistingModal(true)}
              style={({ pressed }) => [styles.addCategoryButton, pressed && { opacity: 0.8 }]}
              accessibilityLabel="إضافة فئة موجودة من المجموعات المدمجة"
              accessibilityRole="button"
            >
              <Ionicons accessible={false} name="add-circle-outline" size={22} color={colors.primary} />
              <Text style={styles.addCategoryButtonText}>إضافة فئة موجودة</Text>
            </Pressable>
            <Pressable
              onPress={() => { setCreateCategoryTitle(''); setShowCreateCategoryModal(true); }}
              style={({ pressed }) => [styles.addCategoryButton, styles.addCategoryButtonPrimary, pressed && { opacity: 0.8 }]}
              accessibilityLabel="إنشاء فئة جديدة داخل هذه المجموعة"
              accessibilityRole="button"
            >
              <Ionicons accessible={false} name="construct-outline" size={22} color={colors.onAccent} />
              <Text style={styles.addCategoryButtonTextPrimary}>فئة جديدة</Text>
            </Pressable>
          </View>
        }
      />

      {/* Add Existing Category Modal */}
      {showAddExistingModal && (
        <View style={styles.modalOverlay} onTouchStart={() => setShowAddExistingModal(false)}>
          <View style={styles.modalContent} onTouchStart={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إضافة فئة موجودة</Text>
              <Pressable
                onPress={() => setShowAddExistingModal(false)}
                style={styles.modalClose}
                accessibilityLabel="إغلاق"
              >
                <Ionicons accessible={false} name="close-outline" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              style={styles.modalSearchInput}
              placeholder="ابحث عن فئة..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            {filteredAvailableCategories.length === 0 ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.modalEmptyText}>
                  {searchQuery
                    ? 'لا توجد نتائج للبحث'
                    : 'جميع الفئات المدمجة مضافة بالفعل أو غير متاحة'}
                </Text>
              </View>
            ) : (
              <FlashList
                data={filteredAvailableCategories}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleAddExistingCategory(item)}
                    style={({ pressed }) => [
                      styles.modalItem,
                      pressed && { backgroundColor: colors.neutralSurfacePressed },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.modalItemText}>{item}</Text>
                    <Ionicons accessible={false} name="add-outline" size={20} color={colors.primary} />
                  </Pressable>
                )}
                keyExtractor={(item) => item}
                contentContainerStyle={styles.modalListContent}
                showsVerticalScrollIndicator={false}
              />
            )}
          </View>
        </View>
      )}

      {/* Create Custom Category Modal */}
      {showCreateCategoryModal && (
        <View style={styles.modalOverlay} onTouchStart={() => setShowCreateCategoryModal(false)}>
          <View style={styles.modalContent} onTouchStart={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>فئة جديدة</Text>
              <Pressable
                onPress={() => setShowCreateCategoryModal(false)}
                style={styles.modalClose}
                accessibilityLabel="إغلاق"
              >
                <Ionicons accessible={false} name="close-outline" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={styles.modalDescription}>
              أدخل عنوان الفئة الجديدة. سيتم إنشاؤها فارغة ويمكنك إضافة أذكار إليها لاحقاً.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="عنوان الفئة (مثال: أذكار الصباح المخصصة)"
              autoFocus
              value={createCategoryTitle}
              onChangeText={setCreateCategoryTitle}
              onSubmitEditing={() => handleCreateCustomCategory(createCategoryTitle)}
              maxLength={100}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowCreateCategoryModal(false)}
                style={styles.modalActionCancel}
              >
                <Text style={styles.modalActionCancelText}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={() => handleCreateCustomCategory(createCategoryTitle)}
                disabled={!createCategoryTitle.trim()}
                accessibilityRole="button"
                accessibilityLabel="إنشاء الفئة"
                accessibilityState={{ disabled: !createCategoryTitle.trim() }}
                style={[styles.modalActionConfirm, !createCategoryTitle.trim() && { opacity: 0.45 }]}
              >
                <Text style={styles.modalActionConfirmText}>إنشاء</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* Rename Custom Category Modal */}
      {showRenameCategoryModal && (
        <View style={styles.modalOverlay} onTouchStart={() => setShowRenameCategoryModal(null)}>
          <View style={styles.modalContent} onTouchStart={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إعادة تسمية الفئة</Text>
              <Pressable
                onPress={() => setShowRenameCategoryModal(null)}
                style={styles.modalClose}
                accessibilityLabel="إغلاق"
              >
                <Ionicons accessible={false} name="close-outline" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="العنوان الجديد"
              value={renameCategoryTitle}
              onChangeText={setRenameCategoryTitle}
              autoFocus
              onSubmitEditing={() => handleRenameCategory(showRenameCategoryModal.id, renameCategoryTitle)}
              maxLength={100}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowRenameCategoryModal(null)}
                style={styles.modalActionCancel}
              >
                <Text style={styles.modalActionCancelText}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={() => handleRenameCategory(showRenameCategoryModal.id, renameCategoryTitle)}
                disabled={!renameCategoryTitle.trim()}
                accessibilityRole="button"
                accessibilityLabel="حفظ اسم الفئة"
                accessibilityState={{ disabled: !renameCategoryTitle.trim() }}
                style={[styles.modalActionConfirm, !renameCategoryTitle.trim() && { opacity: 0.45 }]}
              >
                <Text style={styles.modalActionConfirmText}>حفظ</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

export default GroupScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerInfo: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  categoryCount: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  homeButton: {
    marginTop: spacing.lg,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  homeButtonText: {
    color: colors.background,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
  },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  addCategorySection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
  },
  addCategoryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    minHeight: 48,
  },
  addCategoryButtonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  addCategoryButtonText: {
    flexShrink: 1,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.primary,
    textAlign: 'center',
  },
  addCategoryButtonTextPrimary: {
    flexShrink: 1,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.onAccent,
    textAlign: 'center',
  },
  customCategoriesSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  customCategoriesHeader: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    textAlign: 'auto',
  },
  customListContent: {
    paddingBottom: spacing.xl,
  },
  // Modal styles
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.sheetBackground,
    borderRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: {
    flex: 1,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  modalClose: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchInput: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    backgroundColor: colors.background,
    marginBottom: spacing.md,
    // بلا textAlign/writingDirection: TextInput يفسّر المحاذاة فيزيائيًا
    // بخلاف Text، وforceRTL يكفي لبدء العربية يمينًا دون قلب اللاتينية.
  },
  modalInput: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    backgroundColor: colors.background,
    marginBottom: spacing.md,
    // بلا textAlign/writingDirection: TextInput يفسّر المحاذاة فيزيائيًا
    // بخلاف Text، وforceRTL يكفي لبدء العربية يمينًا دون قلب اللاتينية.
  },
  modalDescription: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  modalListContent: {
    maxHeight: 300,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutralDividerSoft,
  },
  modalItemText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    flex: 1,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  modalEmpty: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  modalActionCancel: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  modalActionCancelText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
  },
  modalActionConfirm: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  modalActionConfirmText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.onAccent,
  },
});
