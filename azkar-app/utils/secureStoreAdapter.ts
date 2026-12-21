// utils/secureStoreAdapter.ts — محول SecureStore لجلسة Supabase (قابل للاختبار).
// 43-2 (ضيّق): فشل الحفظ/القراءة/الحذف كان يمر بلا أثر مرئي. هنا يُسجَّل
// ثم يُعاد رميه — لا ابتلاع يدّعي نجاح الحفظ. ضمان الحفظ نفسه (تقطيع
// القيم/بديل تخزين) قرار تخزين منفصل لم يُحسم هنا.

export interface SecureStoreLike {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

export const createSecureStoreAdapter = (
  store: SecureStoreLike,
  logError: (message: string, error: unknown) => void = (message, error) => console.error(message, error),
) => ({
  getItem: async (key: string): Promise<string | null> => {
    try {
      return await store.getItemAsync(key);
    } catch (error) {
      logError('SecureStore getItem failed (session read):', error);
      throw error;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await store.setItemAsync(key, value);
    } catch (error) {
      logError('SecureStore setItem failed (session may not persist):', error);
      throw error;
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await store.deleteItemAsync(key);
    } catch (error) {
      logError('SecureStore removeItem failed (session may remain stored):', error);
      throw error;
    }
  },
});
