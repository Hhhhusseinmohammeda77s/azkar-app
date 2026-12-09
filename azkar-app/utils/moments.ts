// utils/moments.ts
// Clock-based moments only. Prayer-time calculation is intentionally absent.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createMMKV } from 'react-native-mmkv';

export type Moment = 'morning' | 'day' | 'evening' | 'night';
export type MomentWindow = [string, string];
export type MomentWindows = Record<Moment, MomentWindow>;

const storage = createMMKV({ id: 'moments-storage' });
const WINDOWS_KEY = 'momentWindows';
const NIGHT_OVERRIDE_KEY = 'nightModeOverride';

export const DEFAULT_MOMENT_WINDOWS: MomentWindows = {
  morning: ['04:00', '11:00'],
  day: ['11:00', '15:30'],
  evening: ['15:30', '21:00'],
  night: ['21:00', '04:00'],
};

const labels: Record<Moment, string> = {
  morning: 'بعد الفجر',
  day: 'النهار',
  evening: 'بعد العصر',
  night: 'قبل النوم',
};

const listeners = new Set<() => void>();
let storageSubscription: { remove: () => void } | null = null;
const subscribe = (listener: () => void) => {
  if (listeners.size === 0) {
    storageSubscription = storage.addOnValueChangedListener(() => {
      listeners.forEach((notify) => notify());
    });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      storageSubscription?.remove();
      storageSubscription = null;
    }
  };
};

let cachedWindowsJson: string | null | undefined;
let cachedWindows: MomentWindows | undefined;
let cachedSettings: { windows: MomentWindows; nightModeOverride: boolean | null } | undefined;
let cachedOverride: boolean | null | undefined;

const cloneDefaultWindows = (): MomentWindows => ({
  morning: [...DEFAULT_MOMENT_WINDOWS.morning],
  day: [...DEFAULT_MOMENT_WINDOWS.day],
  evening: [...DEFAULT_MOMENT_WINDOWS.evening],
  night: [...DEFAULT_MOMENT_WINDOWS.night],
});

const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

const parseTime = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const isValidWindow = (value: unknown): value is MomentWindow =>
  Array.isArray(value) && value.length === 2 && isTime(value[0]) && isTime(value[1]) && value[0] !== value[1];

/** Check contiguity and full 24-hour coverage, including the midnight wrap.
 * The four windows must form ONE sorted chain: each window's end equals the
 * next window's start (wrapping past midnight). The old check only asked
 * that each end match SOME start, which accepted overlapping windows —
 * e.g. day 11:00–04:00 alongside evening 15:30–21:00 and night 21:00–04:00 —
 * and then getCurrentMoment reported 'day' at 16:00 and 22:00, so the
 * evening and night wards could never become current. */
const isContinuousDay = (windows: MomentWindows): boolean => {
  const entries = (Object.values(windows) as MomentWindow[]).map(([start, end]) => ({
    start: parseTime(start),
    end: parseTime(end),
  }));
  if (entries.some(({ start, end }) => start === end)) return false;
  const starts = entries.map((entry) => entry.start);
  if (new Set(starts).size !== 4) return false;
  const sorted = [...entries].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[(i + 1) % sorted.length]!;
    if (sorted[i]!.end !== next.start) return false;
  }
  return true;
};

export function getMomentWindows(): MomentWindows {
  const saved = storage.getString(WINDOWS_KEY);
  if (saved === cachedWindowsJson && cachedWindows) return cachedWindows;

  cachedSettings = undefined;
  let windows = cloneDefaultWindows();
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        const candidate = parsed as Partial<Record<Moment, unknown>>;
        const merged = cloneDefaultWindows();
        for (const moment of Object.keys(merged) as Moment[]) {
          if (isValidWindow(candidate[moment])) {
            merged[moment] = [...candidate[moment]] as MomentWindow;
          }
        }
        if (isContinuousDay(merged)) windows = merged;
      }
    } catch {
      // A damaged preference must never prevent the Now screen from opening.
    }
  }
  cachedWindowsJson = saved;
  cachedWindows = windows;
  return windows;
}

export function setMomentWindows(windows: Partial<MomentWindows>): void {
  const current = getMomentWindows();
  const next = cloneDefaultWindows();
  for (const moment of Object.keys(next) as Moment[]) {
    const candidate = windows[moment];
    if (candidate !== undefined && !isValidWindow(candidate)) {
      // BH2-01b: an explicitly provided invalid window (e.g. start == end)
      // used to be silently replaced by the current value, so the editor
      // displayed a time the engine never stored. Refuse it loudly instead.
      throw new Error('وقت غير صالح: يجب أن تكون بداية النافذة ونهايتها وقتين مختلفين.');
    }
    next[moment] = isValidWindow(candidate) ? [...candidate] : [...current[moment]];
  }
  if (!isContinuousDay(next)) {
    throw new Error('يجب أن تغطي نوافذ اللحظات اليوم كاملاً دون فجوات أو تداخل.');
  }
  storage.set(WINDOWS_KEY, JSON.stringify(next));
  cachedWindowsJson = undefined;
}

export function getCurrentMoment(date = new Date()): Moment {
  if (Number.isNaN(date.getTime())) return 'day';
  const minutes = date.getHours() * 60 + date.getMinutes();
  const windows = getMomentWindows();

  for (const moment of Object.keys(windows) as Moment[]) {
    const [start, end] = windows[moment];
    const startMinutes = parseTime(start);
    const endMinutes = parseTime(end);
    const inWindow = startMinutes < endMinutes
      ? minutes >= startMinutes && minutes < endMinutes
      : minutes >= startMinutes || minutes < endMinutes;
    if (inWindow) return moment;
  }

  // getMomentWindows validates full-day coverage; this is a defensive fallback.
  return 'day';
}

export function getMomentLabel(moment: Moment): string {
  return labels[moment];
}

export function getNightModeOverride(): boolean | null {
  if (cachedOverride !== undefined) return cachedOverride;
  cachedSettings = undefined;
  if (!storage.contains(NIGHT_OVERRIDE_KEY)) {
    cachedOverride = null;
    return cachedOverride;
  }
  cachedOverride = storage.getBoolean(NIGHT_OVERRIDE_KEY) === true;
  return cachedOverride;
}

export function setNightModeOverride(value: boolean | null): void {
  cachedOverride = value;
  cachedSettings = undefined;
  if (value === null) storage.remove(NIGHT_OVERRIDE_KEY);
  else storage.set(NIGHT_OVERRIDE_KEY, value);
}

/** Refresh the visible clock; moment windows themselves remain pure and testable. */
export function useMomentClock(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Read-only storage subscription for theme and Now-screen consumers. */
export function useMomentSettings(): { windows: MomentWindows; nightModeOverride: boolean | null } {
  return useSyncExternalStore(
    subscribe,
    () => {
      const windows = getMomentWindows();
      const nightModeOverride = getNightModeOverride();
      if (
        cachedSettings?.windows === windows &&
        cachedSettings.nightModeOverride === nightModeOverride
      ) {
        return cachedSettings;
      }
      cachedSettings = { windows, nightModeOverride };
      return cachedSettings;
    },
    () => ({ windows: DEFAULT_MOMENT_WINDOWS, nightModeOverride: null }),
  );
}
