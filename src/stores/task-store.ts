import { create } from 'zustand';
import type { Task } from '@/types/database';
import type { TaskSearchParams } from '@/validations/task';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-tasks.ts)

export type TaskView = 'list' | 'kanban';

interface TaskStore {
  // UI State
  view: TaskView;
  searchParams: TaskSearchParams;
  selectedTask: Task | null;
  isFormOpen: boolean;
  isDeleteOpen: boolean;
  editingTask: Task | null;
  /** Prefill values for a brand-new task (contextual quick-create). */
  formDefaults: { project_id?: string } | null;

  // UI Actions
  setView: (view: TaskView) => void;
  setSearchParams: (params: Partial<TaskSearchParams>) => void;
  setSelectedTask: (task: Task | null) => void;
  openForm: (task?: Task, defaults?: { project_id?: string }) => void;
  closeForm: () => void;
  openDelete: (task: Task) => void;
  closeDelete: () => void;
  getFilteredTasks: (tasks: Task[]) => Task[];
}

const priorityOrder: Record<Task['priority'], number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const useTaskStore = create<TaskStore>((set, get) => ({
  // UI State
  view: 'list',
  searchParams: {
    query: '',
    status: 'all',
    priority: 'all',
    sort: 'created_at',
    order: 'desc',
  },
  selectedTask: null,
  isFormOpen: false,
  isDeleteOpen: false,
  editingTask: null,
  formDefaults: null,

  // UI Actions
  setView: (view) => set({ view }),

  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedTask: (task) => set({ selectedTask: task }),

  openForm: (task, defaults) =>
    set({
      isFormOpen: true,
      editingTask: task || null,
      formDefaults: task ? null : defaults || null,
    }),

  closeForm: () => set({ isFormOpen: false, editingTask: null, formDefaults: null }),

  openDelete: (task) => set({ isDeleteOpen: true, selectedTask: task }),

  closeDelete: () => set({ isDeleteOpen: false, selectedTask: null }),

  // Filter tasks based on search params (client-side filtering)
  getFilteredTasks: (tasks: Task[]) => {
    const { searchParams } = get();
    let filtered = [...tasks];

    // Filter by search query
    if (searchParams.query) {
      const q = searchParams.query.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q)) ||
          t.labels.some((l) => l.toLowerCase().includes(q))
      );
    }

    // Filter by status
    if (searchParams.status !== 'all') {
      filtered = filtered.filter((t) => t.status === searchParams.status);
    }

    // Filter by priority
    if (searchParams.priority !== 'all') {
      filtered = filtered.filter((t) => t.priority === searchParams.priority);
    }

    // Filter by project
    if (searchParams.project_id) {
      filtered = filtered.filter((t) => t.project_id === searchParams.project_id);
    }

    // Sort
    filtered.sort((a, b) => {
      let aVal: string | number = '';
      let bVal: string | number = '';

      switch (searchParams.sort) {
        case 'title':
          aVal = a.title.toLowerCase();
          bVal = b.title.toLowerCase();
          break;
        case 'status':
          aVal = a.status;
          bVal = b.status;
          break;
        case 'priority':
          aVal = priorityOrder[a.priority];
          bVal = priorityOrder[b.priority];
          break;
        case 'due_date':
          aVal = a.due_date || 'zzzz';
          bVal = b.due_date || 'zzzz';
          break;
        case 'created_at':
          aVal = a.created_at;
          bVal = b.created_at;
          break;
      }

      const cmp = String(aVal).localeCompare(String(bVal));
      return searchParams.order === 'asc' ? cmp : -cmp;
    });

    return filtered;
  },
}));
