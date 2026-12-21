// app/custom-group/[groupId].tsx
// شاشة المجموعة المخصصة — فئات مرجعية ومخصصة مع إدارة كاملة

import React, { useMemo, useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Alert, Platform, TextInput } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { CategoryCard } from '@/components/ui/CategoryCard';
import { pluralize } from '@/utils/pluralize';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import { ATHKAR_GROUPS } from '@/constants/groups';

const CustomGroupScreen = () => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const goHome = useCallback(() => router.replace('/(tabs)'), [router]);

  // Custom groups store
  const customGroups = useCustomGroupsStore((s) => s.groups);
  const categories = useCustomGroupsStore((s) => s.categories);
  const addCategoryRef = useCustomGroupsStore((s) => s.addCategoryRef);
  const removeCategoryRef = useCustomGroupsStore((s) => s.removeCategoryRef);
  const createCustomCategory = useCustomGroupsStore((s) => s.createCustomCategory);
  const renameCustomCategory = useCustomGroupsStore((s) => s.renameCustomCategory);
  const deleteCustomCategory = useCustomGroupsStore((s) => s.deleteCustomCategory);
  const renameGroup = useCustomGroupsStore((s) => s.renameGroup);
  const deleteGroup = useCustomGroupsStore((s) => s.deleteGroup);
  const getAllCategoryTitlesInGroup = useCustomGroupsStore((s) => s.getAllCategoryTitlesInGroup);
  const getCategoryRefsInGroup = useCustomGroupsStore((s) => s.getCategoryRefsInGroup);
  const getCustomCategoriesInGroup = useCustomGroupsStore((s) => s.getCustomCategoriesInGroup);
  const isBuiltinCategoryTitle = useCustomGroupsStore((s) => s.isBuiltinCategoryTitle);
  const isTitleUnique = useCustomGroupsStore((s) => s.isTitleUnique);

  const group = useMemo(
    () => customGroups.find(g => g.id === groupId),
    [customGroups, groupId]
  );

  // Set screen title
  React.useEffect(() => {
    if (group) {
      navigation.setOptions({ title: group.title });
    }
  }, [group, navigation]);

  // All category titles in this group (refs + custom)
  const allCategoryTitles = useMemo(
    () => getAllCategoryTitlesInGroup(groupId),
    // البيانات نفسها في التبعيات: الدوال ثابتة، وبدونها تبقى الشاشة
    // «٠ فئة» بعد الإنشاء حتى الخروج والعودة.
    [getAllCategoryTitlesInGroup, groupId, customGroups, categories]
  );

  // Built-in category titles for "Add existing category" search
  const builtinCategoryTitles = useMemo(() => {
    const titles: string[] = [];
    for (const g of ATHKAR_GROUPS) {
      titles.push(...g.categories);
    }
    return titles;
  }, []);

  // Filter out already added categories
  const availableBuiltinCategories = useMemo(
    () => builtinCategoryTitles.filter(
      title => !getCategoryRefsInGroup(groupId).includes(title) &&
        !getCustomCategoriesInGroup(groupId).some(c => c.title === title)
    ),
    [builtinCategoryTitles, groupId, getCategoryRefsInGroup, getCustomCategoriesInGroup, customGroups, categories]
  );

  // Separate refs and custom categories for rendering
  const categoryRefs = useMemo(
    () => getCategoryRefsInGroup(groupId),
    [getCategoryRefsInGroup, groupId, customGroups]
  );
  const customCategories = useMemo(
    () => getCustomCategoriesInGroup(groupId),
    [getCustomCategoriesInGroup, groupId, categories]
  );

  // State for modals
  const [showAddExistingModal, setShowAddExistingModal] = useState(false);
  const [showCreateCategoryModal, setShowCreateCategoryModal] = useState(false);
  const [showRenameCategoryModal, setShowRenameCategoryModal] = useState<{ id: string; title: string } | null>(null);
  const [showRenameGroupModal, setShowRenameGroupModal] = useState(false);
  const [renameGroupTitle, setRenameGroupTitle] = useState('');
  // حقول مضبوطة: زر إنشاء/حفظ يقرأ ما كُتب فعلًا، لا يغلق فقط ولا يمرر القديم.
  const [createCategoryTitle, setCreateCategoryTitle] = useState('');
  const [renameCategoryTitle, setRenameCategoryTitle] = useState('');
  React.useEffect(() => {
    if (showRenameCategoryModal) setRenameCategoryTitle(showRenameCategoryModal.title);
  }, [showRenameCategoryModal]);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAvailableCategories = useMemo(
    () => availableBuiltinCategories.filter(title =>
      title.includes(searchQuery)
    ),
    [availableBuiltinCategories, searchQuery]
  );

  // Render item for FlashList
  const renderItem = useCallback(
    ({ item }: { item: { title: string; type: 'ref' | 'custom'; categoryId?: string } }) => {
      const isCustom = item.type === 'custom';
      return (
        <CategoryCard
          category={item.title}
          groupColor={colors.primary}
          isCustom={isCustom}
          onPress={() => router.push(`/athkar/${encodeURIComponent(item.title)}`)}
          onManage={isCustom ? () => handleManageCustomCategory(item.categoryId!, item.title) : undefined}
        />
      );
    },
    [colors.primary, router]
  );

  const keyExtractor = useCallback(
    (item: { title: string; type: 'ref' | 'custom'; categoryId?: string }) =>
      `${item.type}-${item.title}-${item.categoryId ?? ''}`,
    []
  );

  // Combined list for rendering
  const combinedList = useMemo(() => [
    ...categoryRefs.map(title => ({ title, type: 'ref' as const })),
    ...customCategories.map(cat => ({ title: cat.title, type: 'custom' as const, categoryId: cat.id })),
  ], [categoryRefs, customCategories]);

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
      setShowRenameCategoryModal(null); // بلا تغيير: إغلاق صريح لا صمت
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
    try {
      addCategoryRef(groupId, title);
      setShowAddExistingModal(false);
      setSearchQuery('');
    } catch (e) {
      Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر الإضافة');
    }
  }, [addCategoryRef, groupId]);

  const handleCreateCustomCategory = useCallback((title: string) => {
    if (!title.trim()) return;
    try {
      createCustomCategory(groupId, title.trim());
      setCreateCategoryTitle('');
      setShowCreateCategoryModal(false);
    } catch (e) {
      Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إنشاء الفئة');
    }
  }, [createCustomCategory, groupId]);

  const handleRenameGroup = useCallback(() => {
    if (!group) return;
    if (Platform.OS === 'web') {
      const title = window.prompt('إعادة تسمية المجموعة:', group.title);
      if (title?.trim() && title.trim() !== group.title) {
        try {
          renameGroup(groupId, title.trim());
        } catch (e) {
          Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إعادة التسمية');
        }
      }
    } else {
      setRenameGroupTitle(group.title);
      setShowRenameGroupModal(true);
    }
  }, [group, groupId, renameGroup]);

  const handleRenameGroupSubmit = useCallback(() => {
    if (!group) return;
    const title = renameGroupTitle.trim();
    if (title && title !== group.title) {
      try {
        renameGroup(groupId, title);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إعادة التسمية');
      }
    }
    setShowRenameGroupModal(false);
  }, [group, groupId, renameGroup, renameGroupTitle]);

  const handleDeleteGroup = useCallback(() => {
    if (!group) return;
    const customCats = getCustomCategoriesInGroup(groupId);
    const refs = getCategoryRefsInGroup(groupId);
    const message = `سيُحذف مجموعة "${group.title}". الفئات المرجعية (${refs.length}) تبقى في مجموعاتها الأصلية، ${
      customCats.length > 0
        ? `والفئات المخصصة داخلها (${customCats.length}) ستُحذف بأذكارها`
        : 'ولا توجد فئات مخصصة داخلها'
    }.`;

    const confirmDelete = () => {
      try {
        deleteGroup(groupId);
        router.replace('/(tabs)/library');
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر الحذف');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(message)) confirmDelete();
    } else {
      Alert.alert('حذف المجموعة', message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'حذف', style: 'destructive', onPress: confirmDelete },
      ]);
    }
  }, [group, groupId, deleteGroup, router, getCustomCategoriesInGroup, getCategoryRefsInGroup]);

  const handleRemoveRef = useCallback((title: string) => {
    const message = `ستُزال "${title}" من هذه المجموعة فقط، وتبقى في مجموعتها الأصلية بتقدمها.`;
    const confirmRemove = () => {
      try {
        removeCategoryRef(groupId, title);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر الإزالة');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(message)) confirmRemove();
    } else {
      Alert.alert('إزالة الفئة المرجعية', message, [
        { text: 'إلغاء', style: 'cancel' },
        { text: 'إزالة', style: 'destructive', onPress: confirmRemove },
      ]);
    }
  }, [removeCategoryRef, groupId]);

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

  const totalCategories = allCategoryTitles.length;
  const categoryLabel = pluralize(totalCategories, {
    one: 'فئة', two: 'فئتان', few: 'فئات', many: 'فئة',
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Header with category count and actions */}
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <Text style={styles.categoryCount}>{categoryLabel}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={handleRenameGroup}
            style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.7 }]}
            accessibilityLabel={`إعادة تسمية مجموعة ${group.title}`}
            accessibilityRole="button"
          >
            <Ionicons accessible={false} name="create-outline" size={24} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={handleDeleteGroup}
            style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.7 }]}
            accessibilityLabel={`حذف مجموعة ${group.title}`}
            accessibilityRole="button"
          >
            <Ionicons accessible={false} name="trash-outline" size={24} color={colors.dangerText} />
          </Pressable>
        </View>
      </View>

      {/* Add Category Buttons */}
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

      {/* Categories List */}
      {combinedList.length > 0 ? (
        <FlashList
          data={combinedList}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyListContainer}>
              <Text style={styles.emptyListText}>لا توجد فئات في هذه المجموعة</Text>
            </View>
          }
        />
      ) : (
        <View style={styles.emptyListContainer}>
          <Text style={styles.emptyListText}>لا توجد فئات في هذه المجموعة</Text>
          <Text style={styles.emptyListSubtitle}>
            ابدأ بإضافة فئة موجودة أو إنشاء فئة جديدة
          </Text>
        </View>
      )}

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

      {/* Rename Group Modal */}
      {showRenameGroupModal && (
        <View style={styles.modalOverlay} onTouchStart={() => setShowRenameGroupModal(false)}>
          <View style={styles.modalContent} onTouchStart={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إعادة تسمية المجموعة</Text>
              <Pressable
                onPress={() => setShowRenameGroupModal(false)}
                style={styles.modalClose}
                accessibilityLabel="إغلاق"
              >
                <Ionicons accessible={false} name="close-outline" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="العنوان الجديد"
              value={renameGroupTitle}
              onChangeText={setRenameGroupTitle}
              autoFocus
              onSubmitEditing={handleRenameGroupSubmit}
              maxLength={100}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowRenameGroupModal(false)}
                style={styles.modalActionCancel}
              >
                <Text style={styles.modalActionCancelText}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={handleRenameGroupSubmit}
                style={styles.modalActionConfirm}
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

export default CustomGroupScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerInfo: {
    flex: 1,
  },
  categoryCount: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  headerButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.neutralSurface,
  },
  addCategorySection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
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
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  emptyListContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  emptyListText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyListSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textSecondary,
    textAlign: 'center',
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