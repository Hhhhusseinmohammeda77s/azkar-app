// app/(tabs)/library.tsx
// المكتبة — كل المجموعات بترتيبها الثابت، مع إبراز الورد المستحق

import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, Platform, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ATHKAR_GROUPS } from '@/constants/groups';
import { GroupCard } from '@/components/ui/GroupCard';
import { useAppTheme } from '@/hooks/useAppTheme';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { getDueGroupId, getMomentLabel, getSearchMoment } from '@/utils/searchHelpers';
import { useMomentClock, useMomentSettings } from '@/utils/moments';
import { useCustomGroupsStore } from '@/store/useCustomGroupsStore';
import { formatArabicNumber } from '@/utils/arabicNumbers';

const LibraryScreen = () => {
  const { colors, glassStyles, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  const router = useRouter();
  const now = useMomentClock();
  useMomentSettings();
  const currentMoment = getSearchMoment(now);
  const dueGroupId = getDueGroupId(currentMoment);

  // Custom groups state
  const customGroups = useCustomGroupsStore((s) => s.groups);
  const createGroup = useCustomGroupsStore((s) => s.createGroup);
  const renameGroup = useCustomGroupsStore((s) => s.renameGroup);
  const deleteGroup = useCustomGroupsStore((s) => s.deleteGroup);

  const handleSearch = useCallback(() => router.push('/search'), [router]);
  const handleFavorites = useCallback(() => router.push('/favorites'), [router]);

  // Modal state for group creation/rename
  const [showGroupModal, setShowGroupModal] = useState<{ type: 'create' | 'rename'; groupId?: string; currentTitle?: string } | null>(null);
  const [groupModalTitle, setGroupModalTitle] = useState('');

  // Custom groups section
  const hasCustomGroups = customGroups.length > 0;

  const handleCreateGroup = useCallback(() => {
    setGroupModalTitle('');
    setShowGroupModal({ type: 'create' });
  }, []);

  const handleRenameGroup = useCallback((groupId: string, currentTitle: string) => {
    setGroupModalTitle(currentTitle);
    setShowGroupModal({ type: 'rename', groupId, currentTitle });
  }, []);

  const handleGroupModalSubmit = useCallback(() => {
    if (!showGroupModal) return;
    const title = groupModalTitle.trim();
    if (!title) return;

    if (showGroupModal.type === 'create') {
      try {
        createGroup(title);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إنشاء المجموعة');
      }
    } else if (showGroupModal.type === 'rename' && showGroupModal.groupId && title !== showGroupModal.currentTitle) {
      try {
        renameGroup(showGroupModal.groupId, title);
      } catch (e) {
        Alert.alert('خطأ', e instanceof Error ? e.message : 'تعذر إعادة التسمية');
      }
    }
    setShowGroupModal(null);
  }, [createGroup, renameGroup, showGroupModal, groupModalTitle]);

  const handleDeleteGroup = useCallback((groupId: string, title: string, categoryCount: number) => {
    const customCategoriesCount = useCustomGroupsStore.getState().getCustomCategoriesInGroup(groupId).length;
    const refsCount = useCustomGroupsStore.getState().getCategoryRefsInGroup(groupId).length;
    const totalCategories = categoryCount + customCategoriesCount;

    const message = `سيُحذف مجموعة "${title}". الفئات المرجعية (${formatArabicNumber(refsCount)}) تبقى في مجموعاتها الأصلية، ${
      customCategoriesCount > 0
        ? `والفئات المخصصة داخلها (${formatArabicNumber(customCategoriesCount)}) ستُحذف بأذكارها`
        : 'ولا توجد فئات مخصصة داخلها'
    }.`;

    const confirmDelete = () => {
      try {
        deleteGroup(groupId);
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
  }, [deleteGroup]);

  // Helper to get all category titles in a built-in group (built-in + refs + custom attached)
  const getAllCategoriesInBuiltinGroup = useCallback((builtinGroupId: string) => {
    const state = useCustomGroupsStore.getState();
    return state.getAllCategoriesInBuiltinGroup(builtinGroupId);
  }, []);

  const renderCustomGroupCard = useCallback((group: typeof customGroups[0], index: number) => {
    const categoryRefs = useCustomGroupsStore.getState().getCategoryRefsInGroup(group.id);
    const customCategories = useCustomGroupsStore.getState().getCustomCategoriesInGroup(group.id);
    const allCategories = [...categoryRefs, ...customCategories.map(c => c.title)];

    return (
      <GroupCard
        key={group.id}
        id={group.id as any} // Custom group ID, not in GroupId type
        title={group.title}
        icon="folder-outline"
        categoryCount={allCategories.length}
        categories={allCategories}
        index={index}
        isDue={false}
        progress={0}
        isCustom={true}
        onManage={() => router.push(`/custom-group/${group.id}`)}
      />
    );
  }, [router]);

  const renderEmptyCustomGroups = useMemo(() => (
    <Pressable
      onPress={handleCreateGroup}
      style={({ pressed }) => [
        styles.emptyCustomGroupsCard,
        glassStyles.glassPanel,
        pressed && { opacity: 0.85 },
      ]}
      accessibilityLabel="إنشاء مجموعتك الأولى"
      accessibilityRole="button"
    >
      <View style={styles.emptyCustomIcon}>
        <Ionicons accessible={false} name="add-circle-outline" size={28} color={colors.secondary} />
      </View>
      <View style={styles.emptyCustomTextContainer}>
        <Text style={styles.sectionTitle}>أنشئ مجموعتك الأولى</Text>
        <Text style={styles.emptyCustomSubtitle}>
          اجمع فئات من مجموعات مختلفة أو أنشئ فئاتك الخاصة
        </Text>
      </View>
    </Pressable>
  ), [colors, glassStyles, handleCreateGroup]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <Stack.Screen options={{ title: 'المكتبة' }} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={handleSearch}
          style={({ pressed }) => [
            styles.searchBar,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityLabel="ابحث عن ذكر أو فئة"
          accessibilityRole="button"
        >
          <Ionicons accessible={false} name="search-outline" size={22} color={colors.secondary} />
          <Text style={styles.searchText}>ابحث عن ذكر أو فئة…</Text>
        </Pressable>

        <Pressable
          onPress={handleFavorites}
          style={({ pressed }) => [
            styles.favoritesCard,
            glassStyles.glassPanel,
            pressed && { opacity: 0.85 },
          ]}
          accessibilityLabel="فتح الأذكار المفضلة"
          accessibilityRole="button"
        >
          <View style={styles.favoriteIcon}>
            <Ionicons accessible={false} name="star" size={22} color={colors.secondary} />
          </View>
          <View style={styles.favoriteTextContainer}>
            <Text style={styles.sectionTitle}>المفضلة</Text>
            <Text style={styles.favoriteSubtitle}>أذكارك المحفوظة في مكان واحد</Text>
          </View>
          <Ionicons accessible={false} name="chevron-back-outline" size={20} color={colors.textSecondary} />
        </Pressable>

        {/* Custom Groups Section */}
        <View style={styles.customGroupsSection}>
          <View style={[styles.headingRow, styles.headingRowInset]}>
            <Text style={styles.sectionTitle}>مجموعاتي</Text>
            <Pressable
              onPress={handleCreateGroup}
              style={({ pressed }) => [
                styles.createGroupButton,
                pressed && { opacity: 0.7 },
              ]}
              accessibilityLabel="إنشاء مجموعة جديدة"
              accessibilityRole="button"
            >
              <Ionicons accessible={false} name="add-circle-outline" size={22} color={colors.primary} />
            </Pressable>
          </View>
          {hasCustomGroups ? (
            <View style={[styles.grid, styles.gridInset]}>
              {customGroups.map((group, index) => renderCustomGroupCard(group, index))}
            </View>
          ) : (
            renderEmptyCustomGroups
          )}
        </View>

        <View style={styles.headingRow}>
          <Text style={styles.sectionTitle}>كل المجموعات</Text>
          <Text style={styles.momentText}>{getMomentLabel(currentMoment)}</Text>
        </View>
        <View style={styles.grid}>
          {ATHKAR_GROUPS.map((group, index) => {
            const allCategories = getAllCategoriesInBuiltinGroup(group.id);
            return (
              <GroupCard
                key={group.id}
                id={group.id}
                title={group.title}
                icon={group.icon}
                categoryCount={allCategories.length}
                categories={allCategories}
                index={index}
                isDue={group.id === dueGroupId}
                progress={0}
              />
            );
          })}
        </View>
      </ScrollView>
      {/* Group Create/Rename Modal */}
      {showGroupModal && (
        <View style={styles.modalOverlay} onTouchStart={() => setShowGroupModal(null)}>
          <View style={styles.modalContent} onTouchStart={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {showGroupModal.type === 'create' ? 'مجموعة جديدة' : 'إعادة تسمية المجموعة'}
              </Text>
              <Pressable
                onPress={() => setShowGroupModal(null)}
                style={styles.modalClose}
                accessibilityLabel="إغلاق"
              >
                <Ionicons accessible={false} name="close-outline" size={24} color={colors.textSecondary} />
              </Pressable>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="أدخل عنوان المجموعة"
              value={groupModalTitle}
              onChangeText={setGroupModalTitle}
              autoFocus
              maxLength={100}
              onSubmitEditing={handleGroupModalSubmit}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setShowGroupModal(null)}
                style={styles.modalActionCancel}
              >
                <Text style={styles.modalActionCancelText}>إلغاء</Text>
              </Pressable>
              <Pressable
                onPress={handleGroupModalSubmit}
                style={styles.modalActionConfirm}
              >
                <Text style={styles.modalActionConfirmText}>
                  {showGroupModal.type === 'create' ? 'إنشاء' : 'حفظ'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

export default LibraryScreen;

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  searchText: {
    flex: 1,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    lineHeight: typography.sizes.base * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  favoritesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: spacing.md,
  },
  favoriteIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.secondarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteTextContainer: {
    flex: 1,
  },
  favoriteSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    lineHeight: typography.sizes.lg * typography.lineHeights.ui,
    color: colors.textPrimary,
    textAlign: 'auto',
  },
  momentText: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // قيعان بطاقات الصف مستوية: الحاويات تتمدد لارتفاع الصف.
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headingRowInset: {
    marginHorizontal: 0,
  },
  gridInset: {
    paddingHorizontal: 0,
  },
  customGroupsSection: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  createGroupButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.primarySurface,
  },
  emptyCustomGroupsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    padding: spacing.md,
    borderRadius: radius.md,
    gap: spacing.md,
  },
  emptyCustomIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.secondarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCustomTextContainer: {
    flex: 1,
  },
  emptyCustomSubtitle: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    color: colors.textSecondary,
    textAlign: 'auto',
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
