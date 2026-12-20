// components/reader/useCountAction.ts — عدّة واحدة بعقد واحد للواجهات الثلاث:
// القبول والاهتزاز والإعلان وإيصال التراجع كلها من نتيجة المخزن الفعلية،
// لا من لقطة رسم قديمة؛ نقرتان سريعتان عند الهدف = قبول واحد واهتزاز واحد.
import { useCallback } from 'react';
import { AccessibilityInfo } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTasbeehStore } from '@/store/useTasbeehStore';
import { useReaderStore } from '@/store/useReaderStore';
import { countAnnouncement, isKnownCount, shouldAnnounceCountAction, targetOf } from '@/utils/readerMode';

export const announce = (message: string): void => {
  AccessibilityInfo.announceForAccessibility(message);
};

export const useCountAction = (
  id: string,
  category: string,
  count: number | undefined,
  // السبحة تعلن برقمها الحي (liveRegion) فلا ازدواج؛ الصفحة/المحراب يعلنان هنا
  announceEachCount = true,
) => {
  const incrementCount = useTasbeehStore((s) => s.incrementCount);
  const recordCounted = useReaderStore((s) => s.recordCounted);
  const target = targetOf(count);
  return useCallback(() => {
    const result = incrementCount(id, target);
    if (!result.accepted) return;
    recordCounted({ id, target, category, countAfter: result.countAfter });
    if (result.becameComplete) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    // إعلان مهذّب واحد من نتيجة القبول: الرقم الجديد، أو الإكمال وحده عند الهدف.
    // السبحة صامتة هنا كلياً حتى عند الإكمال: رقمها liveRegion يعلن وحده.
    if (shouldAnnounceCountAction(announceEachCount, result)) {
      const message = countAnnouncement(result, target, isKnownCount(count));
      if (message) announce(message);
    }
  }, [id, target, category, count, announceEachCount, incrementCount, recordCounted]);
};
