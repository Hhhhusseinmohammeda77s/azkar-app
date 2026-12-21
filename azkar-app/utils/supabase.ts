import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createSecureStoreAdapter } from './secureStoreAdapter';
import { isSupabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from './supabaseConfig';

// محول تخزين آمن يستخدم نظام التشفير الخاص بـ iOS Keychain و Android KeyStore.
// 43-2: الفشل يُسجَّل ويُعاد رميه، لا يُبتلع كأن الحفظ نجح.
const ExpoSecureStoreAdapter = createSecureStoreAdapter(SecureStore);

// تحميل روابط الاتصال بـ Supabase من متغيرات البيئة العامة في Expo
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-placeholder-supabase-url.supabase.co';
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'your-placeholder-anon-key';

// 43-3: حارس placeholder صريح — شاشات الدخول/الإعدادات تعرضه وتعطّل
// محاولات الحساب بدل رسائل شبكة مضللة على مضيف وهمي.
export const supabaseConfigured = isSupabaseConfigured(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);
export { SUPABASE_NOT_CONFIGURED_MESSAGE };

if (!supabaseConfigured) {
  console.warn(
    '⚠️ تنبيه: لم يتم العثور على متغيرات البيئة EXPO_PUBLIC_SUPABASE_URL و EXPO_PUBLIC_SUPABASE_ANON_KEY. يرجى إعدادها في ملف .env للاتصال الفعلي بقاعدة البيانات السحابية.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    flowType: 'implicit',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false, // يجب إغلاقه في بيئة React Native وتفضيل Deep Links
  },
});
