import { create } from 'zustand';
import type { Project } from '@/types/database';
import type { ProjectSearchParams } from '@/validations/project';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-projects.ts)

interface ProjectStore {
  // UI State
  searchParams: ProjectSearchParams;
  selectedProject: Project | null;
  isFormOpen: boolean;
  isDeleteOpen: boolean;
  editingProject: Project | null;
  /** Prefill values for a brand-new project (contextual quick-create). */
  formDefaults: { client_id?: string } | null;

  // UI Actions
  setSearchParams: (params: Partial<ProjectSearchParams>) => void;
  setSelectedProject: (project: Project | null) => void;
  openForm: (project?: Project, defaults?: { client_id?: string }) => void;
  closeForm: () => void;
  openDelete: (project: Project) => void;
  closeDelete: () => void;
  getFilteredProjects: (projects: Project[]) => Project[];
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  // UI State
  searchParams: {
    query: '',
    status: 'all',
    priority: 'all',
    sort: 'created_at',
    order: 'desc',
  },
  selectedProject: null,
  isFormOpen: false,
  isDeleteOpen: false,
  editingProject: null,
  formDefaults: null,

  // UI Actions
  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedProject: (project) => set({ selectedProject: project }),

  openForm: (project, defaults) =>
    set({
      isFormOpen: true,
      editingProject: project || null,
      formDefaults: project ? null : defaults || null,
    }),

  closeForm: () => set({ isFormOpen: false, editingProject: null, formDefaults: null }),

  openDelete: (project) => set({ isDeleteOpen: true, selectedProject: project }),

  closeDelete: () => set({ isDeleteOpen: false, selectedProject: null }),

  // Filter projects based on search params (client-side filtering)
  getFilteredProjects: (projects: Project[]) => {
    const { searchParams } = get();
    let filtered = [...projects];

    // Filter by search query
    if (searchParams.query) {
      const q = searchParams.query.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q))
      );
    }

    // Filter by status
    if (searchParams.status !== 'all') {
      filtered = filtered.filter((p) => p.status === searchParams.status);
    }

    // Filter by priority
    if (searchParams.priority !== 'all') {
      filtered = filtered.filter((p) => p.priority === searchParams.priority);
    }

    // Filter by client
    if (searchParams.client_id) {
      filtered = filtered.filter((p) => p.client_id === searchParams.client_id);
    }

    // Sort
    filtered.sort((a, b) => {
      let aVal: string | number = '';
      let bVal: string | number = '';

      switch (searchParams.sort) {
        case 'name':
          aVal = a.name;
          bVal = b.name;
          break;
        case 'status':
          aVal = a.status;
          bVal = b.status;
          break;
        case 'priority':
          const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
          aVal = priorityOrder[a.priority];
          bVal = priorityOrder[b.priority];
          break;
        case 'deadline':
          aVal = a.deadline || 'zzzz';
          bVal = b.deadline || 'zzzz';
          break;
        case 'created_at':
          aVal = a.created_at;
          bVal = b.created_at;
          break;
        case 'progress':
          aVal = a.progress;
          bVal = b.progress;
          break;
      }

      const cmp = String(aVal).localeCompare(String(bVal));
      return searchParams.order === 'asc' ? cmp : -cmp;
    });

    return filtered;
  },
}));
