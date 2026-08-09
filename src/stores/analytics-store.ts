import { create } from 'zustand';
import type { AnalyticsPreset } from '@/validations/analytics';

// UI-only state managed by Zustand
// Data fetching + aggregation managed by React Query (hooks/use-analytics.ts)

interface AnalyticsStore {
  preset: AnalyticsPreset;
  customStart: string; // yyyy-MM-dd ('' = unset)
  customEnd: string; // yyyy-MM-dd ('' = unset)

  setPreset: (preset: AnalyticsPreset) => void;
  setCustomRange: (start: string, end: string) => void;
}

export const useAnalyticsStore = create<AnalyticsStore>((set) => ({
  preset: 'this_month',
  customStart: '',
  customEnd: '',

  setPreset: (preset) => set({ preset }),
  setCustomRange: (customStart, customEnd) => set({ customStart, customEnd }),
}));
