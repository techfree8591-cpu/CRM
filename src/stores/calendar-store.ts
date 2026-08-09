import { create } from 'zustand';
import type { CalendarEvent } from '@/types/database';
import type {
  CalendarEventFormData,
  CalendarEventSearchParams,
} from '@/validations/calendar';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-calendar.ts)

export type CalendarView = 'month' | 'week' | 'agenda';

interface CalendarStore {
  // UI State
  view: CalendarView;
  selectedDate: Date;
  searchParams: CalendarEventSearchParams;
  selectedEvent: CalendarEvent | null;
  isFormOpen: boolean;
  isDeleteOpen: boolean;
  editingEvent: CalendarEvent | null;
  /** Partial values pre-filled when opening the create form (e.g. drag-to-create). */
  formPrefill: Partial<CalendarEventFormData> | null;

  // UI Actions
  setView: (view: CalendarView) => void;
  setSelectedDate: (date: Date) => void;
  setSearchParams: (params: Partial<CalendarEventSearchParams>) => void;
  setSelectedEvent: (event: CalendarEvent | null) => void;
  openForm: (prefill?: Partial<CalendarEventFormData>, event?: CalendarEvent) => void;
  closeForm: () => void;
  openDelete: (event: CalendarEvent) => void;
  closeDelete: () => void;
}

export const useCalendarStore = create<CalendarStore>((set) => ({
  // UI State
  view: 'month',
  selectedDate: new Date(),
  searchParams: {
    query: '',
    event_type: 'all',
  },
  selectedEvent: null,
  isFormOpen: false,
  isDeleteOpen: false,
  editingEvent: null,
  formPrefill: null,

  // UI Actions
  setView: (view) => set({ view }),

  setSelectedDate: (date) => set({ selectedDate: date }),

  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedEvent: (event) => set({ selectedEvent: event }),

  openForm: (prefill, event) =>
    set({ isFormOpen: true, editingEvent: event || null, formPrefill: prefill || null }),

  closeForm: () => set({ isFormOpen: false, editingEvent: null, formPrefill: null }),

  openDelete: (event) => set({ isDeleteOpen: true, selectedEvent: event }),

  closeDelete: () => set({ isDeleteOpen: false, selectedEvent: null }),
}));
