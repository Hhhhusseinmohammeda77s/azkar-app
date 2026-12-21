// utils/supabaseConfig.ts — حارس إعداد Supabase (منطق نقي قابل للاختبار).
// 43-3: بناء بلا متغيري بيئة كان يعمل على مضيف placeholder وهمي ويفشل
// برسائل شبكة مضللة؛ الحارس يجعل «هذا البناء غير مُعدّ» صريحة وقابلة للعرض.

export const SUPABASE_NOT_CONFIGURED_MESSAGE =
  'هذا البناء غير مُعدّ للحسابات والمزامنة السحابية. يمكنك القراءة كزائر، وتُحفظ بياناتك على هذا الجهاز.';

export const isSupabaseConfigured = (
  url: string | null | undefined,
  anonKey: string | null | undefined,
): boolean => {
  if (!url || !anonKey) return false;
  const trimmedUrl = url.trim();
  const trimmedKey = anonKey.trim();
  if (!trimmedUrl || !trimmedKey) return false;
  if (trimmedUrl.includes('your-placeholder') || trimmedKey.includes('your-placeholder')) return false;
  try {
    const parsed = new URL(trimmedUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};
