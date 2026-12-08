// components/features/ZekrEditModal.tsx
// مودال تعديل أو إضافة ذكر — Sacred Midnight glassmorphism

import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, radius, type Colors } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';

interface ZekrEditModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (data: { zekr: string; description: string; reference: string; count: number }) => void;
  // وضع الإضافة: جميع الحقول فارغة
  // وضع التعديل: initialData مملوءة ببيانات الذكر المختار
  editMode?: boolean;
  initialData?: {
    id: string;
    zekr: string;
    description: string;
    reference: string;
    count?: number;
  };
  // للتوافق مع الكود القديم الذي يمرر zekr object
  zekr?: { zekr?: string; description?: string; reference?: string; count?: number } | null;
}

export const ZekrEditModal: React.FC<ZekrEditModalProps> = (props) => {
  const { colors, createStyles } = useAppTheme();
  const styles = createStyles(createScreenStyles);
  // تحديد وضع المودال: إضافة أو تعديل
  // إضافة = ليس وضع تعديل ولا توجد بيانات أولية (قبل الإصلاح كان editMode=false يجعلها تعديلاً دائماً)
  const isAddMode = !props.editMode && !props.initialData;

  // مصدر البيانات: initialData له الأولوية، ثم zekr prop
  const sourceData = props.initialData ?? props.zekr;

  const [zekrText, setZekrText]       = useState('');
  const [description, setDescription] = useState('');
  const [reference, setReference]     = useState('');
  const [count, setCount]             = useState('1');

  // تعبئة الحقول عند فتح المودال — يعتمد على sourceData
  useEffect(() => {
    if (props.visible) {
      setZekrText(sourceData?.zekr        ?? '');
      setDescription(sourceData?.description ?? '');
      setReference(sourceData?.reference   ?? '');
      setCount(String(sourceData?.count    ?? 1));
    }
  }, [props.visible, sourceData]);

  const handleSave = () => {
    if (!props.visible || !zekrText.trim()) return;
    props.onSave({
      zekr:        zekrText.trim(),
      description: description.trim(),
      reference:   reference.trim(),
      count:       Math.max(1, parseInt(count, 10) || 1),
    });
    props.onClose();
  };

  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      transparent={true}
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Pressable onPress={props.onClose} style={styles.closeBtn} hitSlop={12}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
            <Text style={styles.headerTitle}>
              {isAddMode ? 'إضافة ذكر جديد' : 'تعديل الذكر'}
            </Text>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* نص الذكر */}
            <Text style={styles.label}>نص الذكر *</Text>
            <TextInput
              style={[styles.input, styles.inputLarge]}
              value={zekrText}
              onChangeText={setZekrText}
              multiline
              textAlign="right"
              textAlignVertical="top"
              placeholder="أدخل نص الذكر هنا..."
              placeholderTextColor={colors.textSecondary}
            />

            {/* الوصف / الفضل */}
            <Text style={styles.label}>الفضل أو الوصف</Text>
            <TextInput
              style={[styles.input, styles.inputMedium]}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlign="right"
              textAlignVertical="top"
              placeholder="فضل أو شرح الذكر (اختياري)..."
              placeholderTextColor={colors.textSecondary}
            />

            {/* المرجع */}
            <Text style={styles.label}>المرجع</Text>
            <TextInput
              style={styles.input}
              value={reference}
              onChangeText={setReference}
              textAlign="right"
              placeholder="المصدر (رواه البخاري...)"
              placeholderTextColor={colors.textSecondary}
            />

            {/* عدد التكرارات */}
            <Text style={styles.label}>عدد التكرارات</Text>
            <TextInput
              style={[styles.input, styles.inputCount]}
              value={count}
              onChangeText={setCount}
              keyboardType="number-pad"
              textAlign="center"
              placeholderTextColor={colors.textSecondary}
            />

            {/* زر الحفظ */}
            <Pressable
              onPress={handleSave}
              disabled={!zekrText.trim()}
              style={({ pressed }) => [
                styles.saveBtn,
                !zekrText.trim() && styles.saveBtnDisabled,
              ]}
            >
              <Text style={styles.saveBtnText}>
                {isAddMode ? 'إضافة الذكر' : 'حفظ التعديلات'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const createScreenStyles = (colors: Colors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: colors.modalBackground,
    borderTopLeftRadius:  radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.neutralBorder,
    maxHeight: '92%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutralDivider,
  },
  headerTitle: {
    flex: 1,
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.lg,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  closeBtn: {
    padding: spacing.xs,
  },
  body: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  label: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'right',
    marginBottom: spacing.xs,
    marginTop: spacing.md,
  },
  input: {
    backgroundColor: colors.inputSurface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.base,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  inputLarge: {
    fontFamily: 'Amiri_400Regular',
    fontSize: 20,
    minHeight: 120,
    lineHeight: 36,
  },
  inputMedium: {
    minHeight: 72,
  },
  inputCount: {
    textAlign: 'center',
    width: 80,
    alignSelf: 'center',
  },
  saveBtn: {
    marginTop: spacing.xl,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.base,
    color: colors.onAccent,
  },
});
