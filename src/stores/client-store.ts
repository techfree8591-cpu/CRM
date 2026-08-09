import { create } from 'zustand';
import type { Client } from '@/types/database';
import type { ClientSearchParams } from '@/validations/client';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-clients.ts)

interface ClientStore {
  // UI State
  searchParams: ClientSearchParams;
  selectedClient: Client | null;
  isFormOpen: boolean;
  isDeleteOpen: boolean;
  editingClient: Client | null;

  // UI Actions
  setSearchParams: (params: Partial<ClientSearchParams>) => void;
  setSelectedClient: (client: Client | null) => void;
  openForm: (client?: Client) => void;
  closeForm: () => void;
  openDelete: (client: Client) => void;
  closeDelete: () => void;
  getFilteredClients: (clients: Client[]) => Client[];
}

export const useClientStore = create<ClientStore>((set, get) => ({
  // UI State
  searchParams: {
    query: '',
    status: 'all',
    sort: 'name',
    order: 'asc',
  },
  selectedClient: null,
  isFormOpen: false,
  isDeleteOpen: false,
  editingClient: null,

  // UI Actions
  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedClient: (client) => set({ selectedClient: client }),

  openForm: (client) =>
    set({ isFormOpen: true, editingClient: client || null }),

  closeForm: () => set({ isFormOpen: false, editingClient: null }),

  openDelete: (client) => set({ isDeleteOpen: true, selectedClient: client }),

  closeDelete: () => set({ isDeleteOpen: false, selectedClient: null }),

  // Filter clients based on search params (client-side filtering)
  getFilteredClients: (clients: Client[]) => {
    const { searchParams } = get();
    let filtered = [...clients];

    // Filter by search query
    if (searchParams.query) {
      const q = searchParams.query.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.company && c.company.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q))
      );
    }

    // Filter by status
    if (searchParams.status !== 'all') {
      filtered = filtered.filter((c) => c.status === searchParams.status);
    }

    // Sort
    filtered.sort((a, b) => {
      const aVal = a[searchParams.sort] || '';
      const bVal = b[searchParams.sort] || '';
      const cmp = String(aVal).localeCompare(String(bVal));
      return searchParams.order === 'asc' ? cmp : -cmp;
    });

    return filtered;
  },
}));
