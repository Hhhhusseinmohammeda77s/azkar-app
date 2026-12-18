export type VerseMarkerVariant = 'hide' | 'amiri';

// The owner switches this single value after comparing both variants on-device.
export const VERSE_MARKER_VARIANT: VerseMarkerVariant = 'hide';

export interface VerseMarkerDisplaySegment {
  text: string;
  isVerseMarker: boolean;
}

/**
 * Splits display text without changing the source stored in the athkar data.
 * Only U+06DD immediately followed by Eastern Arabic digits forms a marker.
 * In hide mode the digits remain ordinary Quran-font text, without U+06DD.
 */
export const splitVerseMarkerText = (
  text: string,
  variant: VerseMarkerVariant = VERSE_MARKER_VARIANT,
): VerseMarkerDisplaySegment[] => {
  const segments: VerseMarkerDisplaySegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(/۝[٠-٩]+/g)) {
    const markerStart = match.index;
    if (markerStart > cursor) {
      segments.push({ text: text.slice(cursor, markerStart), isVerseMarker: false });
    }

    segments.push({
      text: variant === 'amiri' ? match[0] : match[0].slice(1),
      isVerseMarker: variant === 'amiri',
    });
    cursor = markerStart + match[0].length;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), isVerseMarker: false });
  }

  return segments;
};
