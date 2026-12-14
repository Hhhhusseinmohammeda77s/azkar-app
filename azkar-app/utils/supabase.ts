import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

// محول تخزين آمن يستخدم نظام التشفير الخاص بـ iOS Keychain و Android KeyStore
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    return SecureStore.deleteItemAsync(key);
  },
};

// تحميل روابط الاتصال بـ Supabase من متغيرات البيئة العامة في Expo
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-placeholder-supabase-url.supabase.co';
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'your-placeholder-anon-key';

if (supabaseUrl.includes('your-placeholder')) {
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
