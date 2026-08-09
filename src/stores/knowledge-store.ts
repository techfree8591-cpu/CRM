import { create } from 'zustand';
import type { KnowledgeBase } from '@/types/database';
import type { KnowledgeSearchParams } from '@/validations/knowledge';

// UI-only state managed by Zustand
// Data fetching managed by React Query (see hooks/use-knowledge.ts)

interface KnowledgeStore {
  // UI State
  searchParams: KnowledgeSearchParams;
  selectedArticle: KnowledgeBase | null;
  isFormOpen: boolean;
  isDeleteOpen: boolean;
  editingArticle: KnowledgeBase | null;

  // UI Actions
  setSearchParams: (params: Partial<KnowledgeSearchParams>) => void;
  setSelectedArticle: (article: KnowledgeBase | null) => void;
  openForm: (article?: KnowledgeBase) => void;
  closeForm: () => void;
  openDelete: (article: KnowledgeBase) => void;
  closeDelete: () => void;
  getFilteredArticles: (articles: KnowledgeBase[]) => KnowledgeBase[];
}

export const useKnowledgeStore = create<KnowledgeStore>((set, get) => ({
  // UI State
  searchParams: {
    query: '',
    category: '',
  },
  selectedArticle: null,
  isFormOpen: false,
  isDeleteOpen: false,
  editingArticle: null,

  // UI Actions
  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedArticle: (article) => set({ selectedArticle: article }),

  openForm: (article) => set({ isFormOpen: true, editingArticle: article || null }),

  closeForm: () => set({ isFormOpen: false, editingArticle: null }),

  openDelete: (article) => set({ isDeleteOpen: true, selectedArticle: article }),

  closeDelete: () => set({ isDeleteOpen: false, selectedArticle: null }),

  // Filter articles based on search params (client-side filtering)
  getFilteredArticles: (articles: KnowledgeBase[]) => {
    const { searchParams } = get();
    let filtered = [...articles];

    // Filter by category
    if (searchParams.category) {
      filtered = filtered.filter((a) => a.category === searchParams.category);
    }

    // Filter by search query (title, content, tags)
    if (searchParams.query) {
      const q = searchParams.query.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          (a.content && a.content.toLowerCase().includes(q)) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    return filtered;
  },
}));
