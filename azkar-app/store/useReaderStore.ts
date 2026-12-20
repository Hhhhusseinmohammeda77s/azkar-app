// store/useReaderStore.ts — وضع القراءة لكل نوع ورد + مرساة القراءة + إيصال آخر عدّة
import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import {
  loadOwnedValue, saveOwnedValue, removeOwnedValue, getOwnerSession,
} from '@/utils/localOwnerStorage';
import {
  canWriteForGeneration, consumeReceipt, isReaderMode, localDayString, mergeAnchor,
  readerGenerationOf,
  sanitizeAnchorByCategory, sanitizeModeByWard,
  type CountReceipt, type ReaderMode, type ReadingAnchor, type ReceiptContext,
} from '@/utils/readerMode';

const storage = createMMKV({ id: 'reader-storage' });

export type LastCounted = CountReceipt;

interface ReaderState {
  modeByWard: Record<string, ReaderMode>;
  anchorByCategory: Record<string, ReadingAnchor>;
  lastCounted: CountReceipt | null; // جلسة فقط — إيصال تراجع يُستهلك مرة واحدة
  ownerGeneration: number; // يتغير عند تبديل الحساب لإعادة تهيئة الشاشة
  readerEpoch: number; // يتغير عند استيراد/تهيئة: كتابات مرساة سابقة لا تعود
  setMode: (wardKey: string, mode: ReaderMode, generation: number) => void;
  setAnchor: (category: string, anchor: ReadingAnchor, generation: number) => void;
  clearAnchor: (category: string) => void;
  recordCounted: (input: { id: string; target: number; category: string; countAfter: number }) => CountReceipt;
  consumeLastCounted: (operationId: string | null | undefined, ctx: Omit<ReceiptContext, 'owner' | 'day'>) => CountReceipt | null;
  clearLastCounted: (match?: { id?: string; category?: string }) => void;
  clearStore: () => void;
  invalidateAfterRestore: () => void;
  hydrateForOwner: () => void;
}

// حالة محفوظة غير صالحة تُنقّى عند التحميل ولا تفرّغ الشاشة أبداً.
const loadModes = (): Record<string, ReaderMode> =>
  sanitizeModeByWard(loadOwnedValue(storage, 'modeByWard', {}));
const loadAnchors = (): Record<string, ReadingAnchor> =>
  sanitizeAnchorByCategory(loadOwnedValue(storage, 'anchorByCategory', {}));

let operationSeq = 0;
// seq يبدأ فوق أعلى محفوظ: إعادة تشغيل التطبيق لا تجعل كتابة جديدة تبدو أقدم.
let anchorSeq = Math.max(0, ...Object.values(loadAnchors()).map((a) => a.seq ?? 0));

export const useReaderStore = create<ReaderState>((set, get) => ({
  modeByWard: loadModes(),
  anchorByCategory: loadAnchors(),
  lastCounted: null,
  ownerGeneration: getOwnerSession().generation,
  readerEpoch: 0,

  setMode: (wardKey, mode, generation) => {
    // اختيار وضع من جيل منشئ قديم (مالك/حقبة سابقة) لا يُكتب في الجيل الحالي.
    if (!canWriteForGeneration(generation, readerGenerationOf(get().ownerGeneration, get().readerEpoch))) return;
    if (!isReaderMode(mode) || get().modeByWard[wardKey] === mode) return;
    const modeByWard = { ...get().modeByWard, [wardKey]: mode };
    saveOwnedValue(storage, 'modeByWard', modeByWard);
    set({ modeByWard });
  },
  setAnchor: (category, anchor, generation) => {
    if (!canWriteForGeneration(generation, readerGenerationOf(get().ownerGeneration, get().readerEpoch))) return;
    const winner = mergeAnchor(get().anchorByCategory[category], {
      ...anchor,
      seq: anchor.seq ?? ++anchorSeq,
    });
    if (!winner) return; // قديمة أو اهتزاز صغير: لا كتابة ولا إعادة رسم
    const anchorByCategory = { ...get().anchorByCategory, [category]: winner };
    saveOwnedValue(storage, 'anchorByCategory', anchorByCategory);
    set({ anchorByCategory });
  },
  clearAnchor: (category) => {
    if (!get().anchorByCategory[category]) return;
    const anchorByCategory = { ...get().anchorByCategory };
    delete anchorByCategory[category];
    saveOwnedValue(storage, 'anchorByCategory', anchorByCategory);
    set({ anchorByCategory });
  },
  recordCounted: ({ id, target, category, countAfter }) => {
    const receipt: CountReceipt = {
      operationId: `${Date.now()}-${++operationSeq}`,
      generation: readerGenerationOf(get().ownerGeneration, get().readerEpoch),
      owner: getOwnerSession().owner,
      day: localDayString(new Date()),
      category,
      id,
      target,
      countAfter,
    };
    set({ lastCounted: receipt });
    return receipt;
  },
  consumeLastCounted: (operationId, ctx) => {
    const { nextStored, receipt } = consumeReceipt(get().lastCounted, operationId, {
      ...ctx,
      generation: readerGenerationOf(get().ownerGeneration, get().readerEpoch),
      owner: getOwnerSession().owner,
      day: localDayString(new Date()),
    });
    if (nextStored !== get().lastCounted) set({ lastCounted: nextStored });
    return receipt;
  },
  clearLastCounted: (match) => {
    const current = get().lastCounted;
    if (!current) return;
    if (match?.id && current.id !== match.id) return;
    if (match?.category && current.category !== match.category) return;
    set({ lastCounted: null });
  },
  clearStore: () => {
    removeOwnedValue(storage, 'modeByWard');
    removeOwnedValue(storage, 'anchorByCategory');
    set({ modeByWard: {}, anchorByCategory: {}, lastCounted: null, readerEpoch: get().readerEpoch + 1 });
  },
  // بعد استيراد نسخة احتياطية: مرساة/إيصال ما قبل الاستيراد لا يصلحان بعده.
  invalidateAfterRestore: () => {
    removeOwnedValue(storage, 'anchorByCategory');
    set({ anchorByCategory: {}, lastCounted: null, readerEpoch: get().readerEpoch + 1 });
  },
  hydrateForOwner: () => {
    const anchors = loadAnchors();
    anchorSeq = Math.max(anchorSeq, ...Object.values(anchors).map((a) => a.seq ?? 0));
    set({
      modeByWard: loadModes(),
      anchorByCategory: anchors,
      lastCounted: null,
      ownerGeneration: getOwnerSession().generation,
      readerEpoch: get().readerEpoch + 1,
    });
  },
}));
