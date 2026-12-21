// utils/settingsUx.ts — منطق نقي لشاشة الإعدادات (بلا React Native):
// حدود لحظات مشتركة ذرّية، سلّم أسبقية الليل/اختيار المستخدم،
// حالة تذكير صادقة والتذكير القادم فعلاً، وخط ١٦–٦٠.
// كل دالة هنا قابلة لاختبار سلوك في Node مباشرة.
import { toArabicDigits } from './arabicNumbers.ts';

export type Moment = 'morning' | 'day' | 'evening' | 'night';
export type MomentWindow = [string, string];
export type MomentWindows = Record<Moment, MomentWindow>;
export type ThemeChoice = 'dark' | 'light' | 'moment';
export type EffectiveMode = 'dark' | 'light';

export const MOMENT_ORDER: readonly Moment[] = ['morning', 'day', 'evening', 'night'];
export const MOMENT_LABELS: Record<Moment, string> = {
  morning: 'بعد الفجر',
  day: 'النهار',
  evening: 'بعد العصر',
  night: 'قبل النوم',
};
/** لا لحظة أقصر من نصف ساعة: حدّ يلتهم جاره يجعل وردًا لا يصير «الآن» أبدًا. */
export const MIN_MOMENT_MINUTES = 30;
export const FONT_MIN = 16;
export const FONT_MAX = 60;

export const parseTimeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return ((h ?? 0) % 24) * 60 + (m ?? 0);
};
export const minutesToTime = (minutes: number): string => {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
/** «٧:٠٠ صباحًا» — كلمة كاملة لا حرف ص/م وحده. */
export const formatTimeArabic = (minutes: number): string => {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const suffix = h24 < 12 ? 'صباحًا' : h24 === 12 ? 'ظهرًا' : 'مساءً';
  return `${toArabicDigits(h12)}:${toArabicDigits(String(m).padStart(2, '0'))} ${suffix}`;
};
export const formatWindowArabic = (window: MomentWindow): string =>
  `من ${formatTimeArabic(parseTimeToMinutes(window[0]))} إلى ${formatTimeArabic(parseTimeToMinutes(window[1]))}`;

/** مدة لحظة بالدقائق مع الالتفاف حول منتصف الليل. */
export const momentDuration = (window: MomentWindow): number => {
  const start = parseTimeToMinutes(window[0]);
  const end = parseTimeToMinutes(window[1]);
  return (end - start + 1440) % 1440;
};

/**
 * سلسلة يوم واحدة بلا تداخل: نهاية كل لحظة = بداية التالية في الترتيب
 * المعلن، ومجموع المدد ١٤٤٠ بالضبط. شرط المجموع ضروري: قفزة منتقي الوقت
 * عبر حدّ الجار (نهاية «بعد الفجر» من ١١:٠٠ إلى ١٧:٠٠) تُبقي السلسلة
 * النصية متصلة لكن المدد تلتفّ حول اليوم (المجموع ٢٨٨٠) فتتداخل النوافذ
 * ولا تصير «بعد العصر» و«قبل النوم» الآن أبدًا. هذا هو مصدر الحقيقة
 * الوحيد للقاعدة: التخزين والاستيراد والمحرر كلها تمرّ به.
 * لا حدّ أدنى هنا: نوافذ قديمة/مستوردة أقصر من ٣٠ دقيقة تبقى مقروءة
 * وقابلة للإصلاح من المحرر، بدل رفضها أو شلّ المحرر بسببها.
 */
export const isDayChain = (windows: MomentWindows): boolean => {
  let total = 0;
  for (let i = 0; i < MOMENT_ORDER.length; i++) {
    const current = windows[MOMENT_ORDER[i]!];
    const next = windows[MOMENT_ORDER[(i + 1) % MOMENT_ORDER.length]!];
    if (current[1] !== next[0]) return false;
    const duration = momentDuration(current);
    // لحظة صفرية (بداية=نهاية) قد تُبقي المجموع ١٤٤٠ مع ثلاث لحظات أخرى،
    // لكنها لا تصير «الآن» أبدًا وتكسر رأس «التالي» — ليست سلسلة يوم.
    if (duration === 0) return false;
    total += duration;
  }
  return total === 1440;
};

/** سلسلة يوم صالحة للمحرر: متصلة بلا تداخل ولا لحظة أقصر من ٣٠ دقيقة. */
export const isContinuousDay = (windows: MomentWindows): boolean =>
  isDayChain(windows) &&
  MOMENT_ORDER.every((moment) => momentDuration(windows[moment]) >= MIN_MOMENT_MINUTES);

/**
 * تحريك حدّ مشترك ذرّيًا: بداية لحظة هي نهاية سابقتها، ونهايتها هي بداية
 * لاحقتها — يتحرك الطرفان معًا في كتابة واحدة، فلا يرفض المحرك التغيير
 * كما كان يفعل المحرر القديم (١٦ خانة مستقلة ضد سلسلة متصلة).
 * يعيد null إذا كسر الحدّ الأدنى لمدة أيٍّ من الجارين.
 */
export const moveMomentBoundary = (
  windows: MomentWindows,
  moment: Moment,
  bound: 'start' | 'end',
  newMinutes: number,
): MomentWindows | null => {
  const index = MOMENT_ORDER.indexOf(moment);
  const previous = MOMENT_ORDER[(index + MOMENT_ORDER.length - 1) % MOMENT_ORDER.length]!;
  const next = MOMENT_ORDER[(index + 1) % MOMENT_ORDER.length]!;
  const time = minutesToTime(newMinutes);
  const candidate: MomentWindows = {
    morning: [...windows.morning],
    day: [...windows.day],
    evening: [...windows.evening],
    night: [...windows.night],
  };
  const affected: Moment[] = bound === 'start' ? [moment, previous] : [moment, next];
  if (bound === 'start') {
    candidate[moment][0] = time;
    candidate[previous][1] = time;
  } else {
    candidate[moment][1] = time;
    candidate[next][0] = time;
  }
  // الحدّ الأدنى يُفرض على الجارين المتأثرين فقط: لحظة قديمة قصيرة في
  // مكان آخر لا تشلّ المحرر كله برسالة كاذبة، وقفزة عبر حدّ الجار
  // يرفضها شرط مجموع ١٤٤٠ في isDayChain مهما بدت المدد كبيرة.
  const valid = isDayChain(candidate) &&
    affected.every((m) => momentDuration(candidate[m]) >= MIN_MOMENT_MINUTES);
  return valid ? candidate : null;
};

export const shiftMomentBoundary = (
  windows: MomentWindows,
  moment: Moment,
  bound: 'start' | 'end',
  deltaMinutes: number,
): MomentWindows | null => {
  const current = parseTimeToMinutes(windows[moment][bound === 'start' ? 0 : 1]);
  return moveMomentBoundary(windows, moment, bound, current + deltaMinutes);
};

export const momentAtMinutes = (windows: MomentWindows, minutes: number): Moment => {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  for (const moment of MOMENT_ORDER) {
    const start = parseTimeToMinutes(windows[moment][0]);
    const duration = momentDuration(windows[moment]);
    if ((wrapped - start + 1440) % 1440 < duration) return moment;
  }
  return 'day';
};

/** اللحظة التالية ومتى تبدأ (دقائق اليوم) وكم تبقّى لها. */
export const nextMoment = (
  windows: MomentWindows,
  minutes: number,
): { moment: Moment; startsAtMinutes: number; inMinutes: number } => {
  const current = momentAtMinutes(windows, minutes);
  const index = MOMENT_ORDER.indexOf(current);
  const following = MOMENT_ORDER[(index + 1) % MOMENT_ORDER.length]!;
  const startsAtMinutes = parseTimeToMinutes(windows[following][0]);
  const inMinutes = (startsAtMinutes - minutes + 1440) % 1440 || 1440;
  return { moment: following, startsAtMinutes, inMinutes };
};

export interface DaySegment {
  moment: Moment;
  startMinutes: number;
  endMinutes: number;
}
/** مقاطع اليوم من منتصف الليل إلى منتصف الليل، منشطرة عند الالتفاف. */
export const daySegments = (windows: MomentWindows): DaySegment[] => {
  const segments: DaySegment[] = [];
  for (const moment of MOMENT_ORDER) {
    const start = parseTimeToMinutes(windows[moment][0]);
    const end = start + momentDuration(windows[moment]);
    if (end <= 1440) {
      segments.push({ moment, startMinutes: start, endMinutes: end });
    } else {
      segments.push({ moment, startMinutes: start, endMinutes: 1440 });
      segments.push({ moment, startMinutes: 0, endMinutes: end - 1440 });
    }
  }
  return segments.sort((a, b) => a.startMinutes - b.startMinutes);
};

/**
 * سلّم الأسبقية المعلن (جولة ٣):
 * ١) تقليل حركة النظام لا يُنقض أبدًا.
 * ٢) «فاتح»/«داكن» الصريح يربح على الليل — الليل لا ينقض اختيارًا صريحًا.
 * ٣) «يتبع اللحظة» وحده يسلّم: نهارًا فاتح، وليلًا داكن مع إيقاف الحركة.
 */
export const resolveThemeLadder = (input: {
  choice: ThemeChoice;
  moment: Moment;
  systemReduceMotion: boolean;
}): { effectiveMode: EffectiveMode; reduceMotion: boolean; nightYielded: boolean } => {
  const { choice, moment, systemReduceMotion } = input;
  if (choice === 'dark' || choice === 'light') {
    return { effectiveMode: choice, reduceMotion: systemReduceMotion, nightYielded: false };
  }
  const night = moment === 'night';
  return {
    effectiveMode: night ? 'dark' : 'light',
    reduceMotion: systemReduceMotion || night,
    nightYielded: night,
  };
};

export const clampFontSize = (size: number): number =>
  Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(size)));
export const stepFontSize = (size: number, delta: number): number =>
  clampFontSize(size + delta);

// ─── التذكيرات: حالة صادقة وموعد قادم فعلي ─────────────────────────────

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'checking';
export interface ReminderInput {
  id: string;
  title: string;
  enabled: boolean;
  hour: number;
  minute: number;
  /** 0=الأحد … 5=الجمعة؛ غائب = يومي. */
  weekday?: number;
  type?: 'quiet' | 'alarm';
  pausedUntil?: number | null;
  ignores?: number;
}

const atTime = (base: Date, hour: number, minute: number): Date => {
  const date = new Date(base);
  date.setHours(hour, minute, 0, 0);
  return date;
};

/** أول موعد فعلي بعد الآن، مع احترام الإيقاف المؤقت واليوم الأسبوعي. */
export const nextReminderOccurrence = (reminder: ReminderInput, now: Date): Date | null => {
  if (!reminder.enabled) return null;
  let candidate = atTime(now, reminder.hour, reminder.minute);
  if (reminder.weekday !== undefined) {
    while (candidate.getDay() !== reminder.weekday || candidate.getTime() <= now.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
      candidate = atTime(candidate, reminder.hour, reminder.minute);
    }
  } else if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  if (reminder.pausedUntil && reminder.pausedUntil > now.getTime()) {
    // المجدول فعليًا: موعد واحد عند انتهاء الإيقاف (أول وقت تذكير بعده).
    let resume = atTime(new Date(reminder.pausedUntil), reminder.hour, reminder.minute);
    if (resume.getTime() < reminder.pausedUntil) {
      resume.setDate(resume.getDate() + 1);
      resume = atTime(resume, reminder.hour, reminder.minute);
    }
    if (reminder.weekday !== undefined) {
      while (resume.getDay() !== reminder.weekday) {
        resume.setDate(resume.getDate() + 1);
        resume = atTime(resume, reminder.hour, reminder.minute);
      }
    }
    return resume;
  }
  return candidate;
};

export type ReminderKind =
  | 'off'
  | 'checking'
  | 'no-permission'
  | 'paused'
  | 'on';

export interface ReminderState {
  kind: ReminderKind;
  /** سطر قصير يقرأ أولًا عند Largest. */
  short: string;
  /** تفصيل صادق كامل حيث يقف الصف. */
  detail: string;
  /** موعد سيصل فعلًا، أو null فلا يُعرض «قادم» كاذب. */
  nextAt: Date | null;
}

export const reminderState = (
  reminder: ReminderInput,
  permission: PermissionState,
  now: Date,
): ReminderState => {
  const time = formatTimeArabic(reminder.hour * 60 + reminder.minute);
  if (!reminder.enabled) {
    return { kind: 'off', short: 'مطفأ بيدك', detail: `وقته المحفوظ ${time} — لن يصلك حتى تفعّله.`, nextAt: null };
  }
  if (permission === 'checking') {
    return { kind: 'checking', short: 'جارٍ فحص صلاحية الإشعارات…', detail: `نيّتك محفوظة: مفعّل في ${time}.`, nextAt: null };
  }
  if (permission !== 'granted') {
    // «لم تُطلب بعد» ليست «مرفوضة»: الصف يقول أيّهما حدث فعلاً.
    const undetermined = permission === 'undetermined';
    return {
      kind: 'no-permission',
      short: undetermined
        ? 'نيّتك محفوظة، وصلاحية الإشعارات لم تُطلب بعد'
        : 'نيّتك محفوظة، لكن الإشعارات موقوفة من الجهاز',
      detail: undetermined
        ? `اخترت التفعيل في ${time} ولن نمحو اختيارك، لكن لن يصلك التذكير حتى تسمح بالإشعارات عند طلبها.`
        : `اخترت التفعيل في ${time} ولن نمحو اختيارك، لكن لن يصلك التذكير حتى تسمح بالإشعارات.`,
      nextAt: null,
    };
  }
  if (reminder.pausedUntil && reminder.pausedUntil > now.getTime()) {
    const resume = nextReminderOccurrence(reminder, now);
    const resumeText = resume
      ? `${formatTimeArabic(resume.getHours() * 60 + resume.getMinutes())} يوم ${toArabicDigits(resume.getDate())}/${toArabicDigits(resume.getMonth() + 1)}`
      : time;
    return {
      kind: 'paused',
      short: 'موقوف مؤقتًا بعد مروره دون إكمال الورد ثلاث مرات',
      detail: `يعود بتذكير واحد في ${resumeText}، ثم يستأنف موعده ${time} عند فتح التطبيق.`,
      nextAt: resume,
    };
  }
  const typeText = reminder.weekday !== undefined
    ? 'أسبوعي كل جمعة، بصوت'
    : reminder.type === 'quiet' ? 'هادئ بلا صوت' : 'منبّه بصوت';
  const ignores = reminder.ignores ?? 0;
  const ignoreWarning = ignores >= 2
    ? ' مرّ موعده دون إكمال الورد مرتين؛ إن مرّ مرة ثالثة سيتوقف أسبوعًا ثم يعود بتذكير واحد، ويستأنف موعده عند فتح التطبيق.'
    : ignores === 1
      ? ' مرّ موعده مرة دون إكمال الورد؛ عند الثالثة يتوقف أسبوعًا ثم يعود بتذكير واحد، ويستأنف موعده عند فتح التطبيق.'
      : '';
  return {
    kind: 'on',
    short: `يعمل — ${typeText} — ${time}`,
    detail: `سيصلك في موعده.${ignoreWarning}`,
    nextAt: nextReminderOccurrence(reminder, now),
  };
};

/** التذكير القادم الذي سيصل فعلًا فقط؛ غيره صمت في الرأس وكلام في الصف. */
export const nextArrivingReminder = (
  reminders: ReminderInput[],
  permission: PermissionState,
  now: Date,
): { reminder: ReminderInput; at: Date } | null => {
  if (permission !== 'granted') return null;
  let best: { reminder: ReminderInput; at: Date } | null = null;
  for (const reminder of reminders) {
    const state = reminderState(reminder, permission, now);
    if (!state.nextAt) continue;
    if (!best || state.nextAt.getTime() < best.at.getTime()) {
      best = { reminder, at: state.nextAt };
    }
  }
  return best;
};

/** وصف موعد قادم: اليوم/غدًا/يوم كذا + الوقت، بأرقام مشرقية. */
export const describeOccurrence = (at: Date, now: Date): string => {
  const time = formatTimeArabic(at.getHours() * 60 + at.getMinutes());
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000);
  if (days === 0) return `اليوم ${time}`;
  if (days === 1) return `غدًا ${time}`;
  return `يوم ${toArabicDigits(at.getDate())}/${toArabicDigits(at.getMonth() + 1)} ${time}`;
};

/** سطر فرق واحد لملخص ما قبل الاستيراد، أو null إن لم يتغير. */
export const diffLine = (label: string, current: string, incoming: string): string | null =>
  current === incoming ? null : `${label}: ${current} ← ${incoming}`;
