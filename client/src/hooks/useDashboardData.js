import { useCallback, useEffect, useRef, useState } from 'react';
import dashboardService from '../services/dashboardService.js';

/**
 * Fetches `/api/analytics` dashboard data with AbortController cleanup and stale-request protection.
 */
export function useDashboardData(queryOptions = {}) {
  const { deadlineDays, interviewDays, recentLimit, months } = queryOptions;

  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const abortControllerRef = useRef(null);
  const requestEpochRef = useRef(0);

  const loadDashboard = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const epoch = ++requestEpochRef.current;

    setIsLoading(true);
    setError(null);

    try {
      const result = await dashboardService.getDashboardData({
        deadlineDays,
        interviewDays,
        recentLimit,
        months,
        signal: controller.signal,
      });

      if (!controller.signal.aborted && requestEpochRef.current === epoch) {
        setData(result);
        setError(null);
      }
    } catch (err) {
      if (err?.isCanceled || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      if (requestEpochRef.current === epoch) {
        setError(err);
      }
    } finally {
      if (!controller.signal.aborted && requestEpochRef.current === epoch) {
        setIsLoading(false);
      }
    }
  }, [deadlineDays, interviewDays, recentLimit, months]);

  useEffect(() => {
    loadDashboard();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadDashboard]);

  return {
    data,
    isLoading,
    error,
    refresh: loadDashboard,
  };
}

export default useDashboardData;
