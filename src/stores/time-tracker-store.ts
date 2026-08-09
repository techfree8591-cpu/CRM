import { create } from 'zustand';
import type { TimeEntryWithRelations } from '@/types/database';
import type { TimeEntrySearchParams } from '@/validations/time-entry';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-time-tracker.ts)

interface TimeTrackerStore {
  // List state
  searchParams: TimeEntrySearchParams;
  selectedEntry: TimeEntryWithRelations | null;

  // Dialogs
  isFormOpen: boolean;
  editingEntry: TimeEntryWithRelations | null;
  isDeleteOpen: boolean;
  deleteTarget: TimeEntryWithRelations | null;

  // Actions
  setSearchParams: (params: Partial<TimeEntrySearchParams>) => void;
  setSelectedEntry: (entry: TimeEntryWithRelations | null) => void;
  openForm: (entry?: TimeEntryWithRelations) => void;
  closeForm: () => void;
  openDelete: (entry: TimeEntryWithRelations) => void;
  closeDelete: () => void;
}

export const useTimeTrackerStore = create<TimeTrackerStore>((set) => ({
  // List state
  searchParams: {
    query: '',
    project_id: '',
  },
  selectedEntry: null,

  // Dialogs
  isFormOpen: false,
  editingEntry: null,
  isDeleteOpen: false,
  deleteTarget: null,

  // Actions
  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedEntry: (entry) => set({ selectedEntry: entry }),

  openForm: (entry) => set({ isFormOpen: true, editingEntry: entry || null }),
  closeForm: () => set({ isFormOpen: false, editingEntry: null }),

  openDelete: (entry) => set({ isDeleteOpen: true, deleteTarget: entry }),
  closeDelete: () => set({ isDeleteOpen: false, deleteTarget: null }),
}));
