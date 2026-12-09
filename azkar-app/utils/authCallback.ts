import { supabase } from '@/utils/supabase';

export const AUTH_REDIRECT_URL = 'azkar://auth/callback';

export type AuthRedirectResult = 'signedIn' | 'recovery' | 'ignored';

const inFlight = new Map<string, Promise<AuthRedirectResult>>();
const completed = new Map<string, AuthRedirectResult>();

const authError = (message: string) => Object.assign(new Error(message), { status: 400 });

const getErrorMessage = (error: unknown): string => {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return '';
};

export const isUnconfirmedEmailError = (error: unknown): boolean =>
  /not confirmed/i.test(getErrorMessage(error));

export const arabicAuthErrorMessage = (error: unknown): string => {
  const message = getErrorMessage(error);
  if (/\p{Script=Arabic}/u.test(message)) return message;
  if (/invalid login credentials/i.test(message)) {
    return 'بيانات الدخول غير صحيحة، يرجى التحقق من البريد وكلمة المرور';
  }
  if (isUnconfirmedEmailError(message)) {
    return 'البريد غير مؤكد — تحقق من بريدك أو أعد إرسال رسالة التأكيد';
  }
  if (/user already registered/i.test(message)) {
    return 'هذا البريد مسجَّل بالفعل — سجّل الدخول بدلًا من إنشاء حساب';
  }
  if (/invalid email/i.test(message)) return 'البريد الإلكتروني غير صالح';
  if (/at least 6 characters|password should be/i.test(message)) {
    return 'كلمة المرور يجب أن لا تقل عن 6 أحرف';
  }
  if (/expired/i.test(message)) {
    return 'انتهت صلاحية الرابط — اطلب رابطًا جديدًا وحاول مرة أخرى';
  }
  if (/network request failed|failed to fetch|fetch failed|networkerror when attempting to fetch/i.test(message)) {
    return 'تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.';
  }
  return 'تعذّر إتمام العملية. حاول مرة أخرى.';
};

const processAuthRedirect = async (url: string): Promise<AuthRedirectResult> => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // ليس رابطاً أصلاً: ليس رابط عودة يخصنا.
    return 'ignored';
  }

  // أي رابط ليس رابط عودة التطبيق (مثلاً رابط إشعار لصفحة أذكار) نتجاهله.
  if (
    parsed.protocol !== 'azkar:' ||
    parsed.hostname !== 'auth' ||
    parsed.pathname !== '/callback' ||
    parsed.username ||
    parsed.password ||
    parsed.port
  ) {
    return 'ignored';
  }

  // Parse the raw query and fragment separately; implicit tokens are in the fragment.
  const query = new URLSearchParams(parsed.search);
  const fragment = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const getParam = (name: string) => query.get(name) ?? fragment.get(name);

  const providerError = getParam('error');
  const errorCode = getParam('error_code');
  const errorDescription = getParam('error_description');
  if (providerError || errorCode || errorDescription) {
    throw authError(
      errorDescription || errorCode || providerError || 'تعذر إكمال المصادقة. حاول مرة أخرى.'
    );
  }

  if (getParam('code')) {
    throw authError(
      'تم استلام رمز PKCE بينما التطبيق يستخدم implicit. اضبط Supabase على implicit أو استخدم تبادل PKCE مع verifier محفوظ.'
    );
  }

  const accessToken = getParam('access_token');
  const refreshToken = getParam('refresh_token');
  if (!accessToken || !refreshToken) {
    // رابط عودة بدون زوج رموز كامل: خطأ قابل للتنفيذ وليس تجاهلاً صامتاً.
    throw authError('الرابط لا يحتوي على بيانات الجلسة. اطلب رابطاً جديداً وحاول مرة أخرى.');
  }

  const { data, error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
  if (!data.session) {
    throw authError('تعذر حفظ جلسة المصادقة. حاول مرة أخرى.');
  }

  return getParam('type') === 'recovery' ? 'recovery' : 'signedIn';
};

/**
 * Navigation contract: `signedIn` -> `/`; `recovery` -> `/auth/reset-password`.
 * Successful URLs are deduplicated in memory; failures remain retryable.
 */
export const completeAuthRedirect = (url: string): Promise<AuthRedirectResult> => {
  const successfulResult = completed.get(url);
  if (successfulResult) return Promise.resolve(successfulResult);

  const pending = inFlight.get(url);
  if (pending) return pending;

  const processing = processAuthRedirect(url);
  inFlight.set(url, processing);

  processing.then(
    (result) => {
      inFlight.delete(url);
      if (result !== 'ignored') completed.set(url, result);
    },
    () => {
      inFlight.delete(url);
    }
  );

  return processing;
};
