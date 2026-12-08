// hooks/useUpdates.ts
// فحص التحديثات الهوائية وتنزيلها وتطبيقها

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

export type UpdateStatus =
  | 'unavailable'
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'reloading'
  | 'error';

export interface UpdatesState {
  status: UpdateStatus;
  checkForUpdates: () => Promise<void>;
}

export const useUpdates = (): UpdatesState => {
  const isSupported = !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled;
  const [status, setStatus] = useState<UpdateStatus>(
    isSupported ? 'idle' : 'unavailable'
  );
  const isMounted = useRef(true);
  const isBusy = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const updateStatus = useCallback((nextStatus: UpdateStatus) => {
    if (isMounted.current) {
      setStatus(nextStatus);
    }
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (!isSupported) {
      updateStatus('unavailable');
      return;
    }
    if (isBusy.current) return;

    isBusy.current = true;
    updateStatus('checking');

    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        updateStatus('upToDate');
        return;
      }

      updateStatus('available');
      updateStatus('downloading');
      const fetchResult = await Updates.fetchUpdateAsync();
      if (fetchResult.isNew) {
        // سيبقى التحديث الجاهز محفوظاً حتى إعادة التشغيل التالية.
        updateStatus('available');
      } else {
        updateStatus('upToDate');
      }
    } catch {
      updateStatus('error');
    } finally {
      isBusy.current = false;
    }
  }, [isSupported, updateStatus]);

  const applyUpdate = useCallback(async () => {
    if (!isSupported) {
      updateStatus('unavailable');
      return;
    }
    if (isBusy.current) return;

    isBusy.current = true;
    updateStatus('reloading');

    try {
      await Updates.reloadAsync();
    } catch {
      updateStatus('error');
    } finally {
      isBusy.current = false;
    }
  }, [isSupported, updateStatus]);

  // فحص هادئ بعد أول عرض: لا ينتظره SplashScreen ولا يظهر أي تنبيه.
  useEffect(() => {
    if (!isSupported) return;

    let cancelled = false;
    const quietCheck = async () => {
      if (isBusy.current) return;
      isBusy.current = true;

      try {
        const result = await Updates.checkForUpdateAsync();
        if (cancelled || !result.isAvailable) return;
        await Updates.fetchUpdateAsync();
        // لا نعيد التشغيل تلقائياً؛ سيُستخدم التحديث عند الفتح التالي.
      } catch {
        // الانقطاع عن الإنترنت أو عدم إعداد خادم التحديثات لا يؤثر على التطبيق.
      } finally {
        isBusy.current = false;
      }
    };

    void quietCheck();
    return () => {
      cancelled = true;
    };
  }, [isSupported]);

  return {
    status,
    checkForUpdates: status === 'available' ? applyUpdate : checkForUpdates,
  };
};
