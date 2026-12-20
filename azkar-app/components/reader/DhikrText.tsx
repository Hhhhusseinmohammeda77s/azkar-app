// components/reader/DhikrText.tsx — نص الذكر فقط، بلا عدّ بالضغط وبلا اقتطاع
import React, { useMemo } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { spacing, typography } from '@/constants/theme';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { splitVerseMarkerText } from '@/utils/verseMarker';

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const BASMALA = 'بسم الله الرحمن الرحيم';
const BASMALA_MARK = /[\u0640\u064B-\u0652\u0654\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06E8\u06EA-\u06ED]/;

interface Segment { text: string; isBasmala: boolean; isQuranic: boolean }

const parse = (text: string, isQuran: boolean): Segment[] => {
  const segments: Segment[] = [];
  const append = (source: string, isBasmala: boolean) => {
    const cleaned = clean(source);
    if (cleaned) segments.push({ text: cleaned, isBasmala, isQuranic: isBasmala || (isQuran && /[﴿﴾١٢٣٤٥٦٧٨٩٠]/.test(cleaned)) });
  };
  for (const rawLine of text.split('\n')) {
    const line = clean(rawLine);
    let plain = '';
    const offsets: number[] = [];
    for (let i = 0; i < line.length; i++) {
      const char = line.charAt(i);
      if (BASMALA_MARK.test(char)) continue;
      offsets.push(i);
      plain += char === 'ٱ' ? 'ا' : char;
    }
    offsets.push(line.length);
    let cursor = 0;
    let match = plain.indexOf(BASMALA);
    while (match !== -1) {
      const start = offsets[match]!;
      const end = offsets[match + BASMALA.length]!;
      append(line.slice(cursor, start), false);
      append(line.slice(start, end), true);
      cursor = end;
      match = plain.indexOf(BASMALA, match + BASMALA.length);
    }
    append(line.slice(cursor), false);
  }
  return segments;
};

interface Props {
  zekr: string;
  description?: string;
  reference?: string;
  localFontSize?: number;
  centered?: boolean;
  selectable?: boolean;
}

export const DhikrText = React.memo(({ zekr, description, reference, localFontSize, centered, selectable = true }: Props) => {
  const { colors } = useAppTheme();
  const globalFontSize = useSettingsStore((s) => s.athkarFontSize);
  const size = localFontSize ?? globalFontSize;
  const isQuran = /[\u06DD﴿﴾]/.test(zekr);
  const segments = useMemo(() => parse(zekr, isQuran), [zekr, isQuran]);

  return (
    <View>
      {/* متن الذكر عقدة TalkBack واحدة؛ الوصف والمرجع عقدتان مستقلتان بعدها
          حتى لا تبتلعهما تسمية المتن عن قارئ الشاشة. */}
      <View accessible accessibilityRole="text" accessibilityLabel={clean(zekr)}>
      {segments.map((seg, idx) => (
        <Text
          key={idx}
          selectable={selectable}
          accessible={false}
          style={{
            fontFamily: seg.isBasmala || seg.isQuranic ? typography.fonts.quran : typography.fonts.athkar,
            fontSize: seg.isBasmala ? size * 1.1 : seg.isQuranic ? size : size * 0.88,
            lineHeight: (seg.isBasmala ? size * 1.1 : seg.isQuranic ? size : size * 0.88) * (seg.isQuranic && !seg.isBasmala ? 1.65 : 1.8),
            color: seg.isBasmala ? colors.secondary : seg.isQuranic ? colors.textAthkar : colors.textSecondary,
            textAlign: seg.isBasmala || centered ? 'center' : 'auto',
            writingDirection: 'rtl',
            marginVertical: seg.isBasmala ? spacing.md : spacing.xs,
          }}
        >
          {seg.isQuranic && !seg.isBasmala
            ? splitVerseMarkerText(seg.text).map((part, partIdx) =>
                part.isVerseMarker ? (
                  <Text key={partIdx} style={{ fontFamily: typography.fonts.athkar }} accessible={false}>{part.text}</Text>
                ) : part.text)
            : seg.text}
        </Text>
      ))}
      </View>
      {!!description && (
        <Text
          style={[styles.description, { color: colors.textSecondary, textAlign: centered ? 'center' : 'auto' }]}
          selectable={selectable}
          accessibilityLabel={`الفضل: ${clean(description)}`}
        >
          {description}
        </Text>
      )}
      {!!reference && (
        <Text
          style={[styles.reference, { color: colors.textHighlight, textAlign: centered ? 'center' : 'auto' }]}
          selectable={selectable}
          accessibilityLabel={`المرجع: ${clean(reference)}`}
        >
          {reference}
        </Text>
      )}
    </View>
  );
});
DhikrText.displayName = 'DhikrText';

const styles = StyleSheet.create({
  reference: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.xs,
    lineHeight: typography.sizes.xs * typography.lineHeights.ui,
    writingDirection: 'rtl',
    marginTop: spacing.sm,
  },
  description: {
    fontFamily: typography.fonts.ui,
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * typography.lineHeights.ui,
    textAlign: 'auto',
    writingDirection: 'rtl',
    marginTop: spacing.md,
  },
});
