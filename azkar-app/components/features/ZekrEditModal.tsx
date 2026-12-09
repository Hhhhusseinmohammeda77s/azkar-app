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

const clampCount = (value: number): number =>
  Number.isNaN(value) ? 1 : Math.min(1000, Math.max(1, Math.trunc(value)));

const parseCount = (value: string): number | null => {
  const normalized = value.trim().replace(/[٠-٩۰-۹]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit <= '٩' ? '٠'.charCodeAt(0) : '۰'.charCodeAt(0))));
  if (!/^[0-9]+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return parsed >= 1 && parsed <= 1000 ? parsed : null;
};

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
  const [hasCountError, setHasCountError] = useState(false);

  // تعبئة الحقول عند فتح المودال — يعتمد على sourceData
  useEffect(() => {
    if (props.visible) {
      setZekrText(sourceData?.zekr        ?? '');
      setDescription(sourceData?.description ?? '');
      setReference(sourceData?.reference   ?? '');
      setCount(String(clampCount(sourceData?.count ?? 1)));
      setHasCountError(false);
    }
  }, [props.visible, sourceData]);

  const handleCountChange = (value: string) => {
    setCount(value);
    setHasCountError(parseCount(value) === null);
  };

  const saveDisabled = !zekrText.trim() || hasCountError;

  const handleSave = () => {
    const validCount = parseCount(count);
    if (!props.visible || !zekrText.trim() || validCount === null) return;
    props.onSave({
      zekr:        zekrText.trim(),
      description: description.trim(),
      reference:   reference.trim(),
      count:       validCount,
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
            <Pressable onPress={props.onClose} style={styles.closeBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel="إغلاق نافذة تعديل الذكر">
              <Ionicons accessible={false} name="close" size={22} color={colors.textSecondary} />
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
              textAlignVertical="top"
              placeholder="أدخل نص الذكر هنا..."
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="نص الذكر، مطلوب"
            />

            {/* الوصف / الفضل */}
            <Text style={styles.label}>الفضل أو الوصف</Text>
            <TextInput
              style={[styles.input, styles.inputMedium]}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              placeholder="فضل أو شرح الذكر (اختياري)..."
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="الفضل أو الوصف، اختياري"
            />

            {/* المرجع */}
            <Text style={styles.label}>المرجع</Text>
            <TextInput
              style={styles.input}
              value={reference}
              onChangeText={setReference}
              placeholder="المصدر (رواه البخاري...)"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="المرجع، اختياري"
            />

            {/* عدد التكرارات */}
            <Text style={styles.label}>عدد التكرارات</Text>
            <TextInput
              style={[styles.input, styles.inputCount]}
              value={count}
              onChangeText={handleCountChange}
              maxLength={4}
              keyboardType="number-pad"
              textAlign="center"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="عدد التكرارات"
              accessibilityHint="أدخل رقمًا صحيحًا بين 1 و 1000"
            />
            {hasCountError && (
              <Text style={styles.countError} accessibilityLiveRegion="polite">
                أدخل رقمًا صحيحًا بين 1 و 1000
              </Text>
            )}

            {/* زر الحفظ */}
            <Pressable
              onPress={handleSave}
              disabled={saveDisabled}
              style={[styles.saveBtn, saveDisabled && styles.saveBtnDisabled]}
              accessibilityRole="button"
              accessibilityLabel={isAddMode ? 'إضافة الذكر' : 'حفظ التعديلات'}
              accessibilityState={{ disabled: saveDisabled }}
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
    textAlign: 'auto',
  },
  closeBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  label: {
    fontFamily: typography.fonts.uiBold,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'auto',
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
    textAlign: 'auto',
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
  countError: {
    marginTop: spacing.xs,
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    color: colors.danger,
    textAlign: 'center',
  },
  saveBtn: {
    minHeight: 48,
    justifyContent: 'center',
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