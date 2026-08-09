'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchKnowledgeArticles,
  fetchKnowledgeArticle,
  createKnowledgeArticle,
  updateKnowledgeArticle,
  deleteKnowledgeArticle,
  fetchKnowledgeActivities,
} from '@/queries/knowledge';
import type { KnowledgeBase } from '@/types/database';
import type { KnowledgeFormData } from '@/validations/knowledge';
import { dashboardKeys } from '@/hooks/use-dashboard';

// Query keys
export const knowledgeKeys = {
  all: ['knowledge'] as const,
  lists: () => [...knowledgeKeys.all, 'list'] as const,
  details: () => [...knowledgeKeys.all, 'detail'] as const,
  detail: (id: string) => [...knowledgeKeys.details(), id] as const,
  activities: (id: string) => [...knowledgeKeys.detail(id), 'activities'] as const,
};

export function useKnowledgeArticles() {
  return useQuery({
    queryKey: knowledgeKeys.lists(),
    queryFn: fetchKnowledgeArticles,
    staleTime: 30 * 1000,
  });
}

export function useKnowledgeArticle(id: string | null) {
  return useQuery({
    queryKey: knowledgeKeys.detail(id ?? ''),
    queryFn: () => fetchKnowledgeArticle(id as string),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

export function useCreateKnowledgeArticle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: KnowledgeFormData) => createKnowledgeArticle(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateKnowledgeArticle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: KnowledgeFormData }) =>
      updateKnowledgeArticle(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteKnowledgeArticle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (article: KnowledgeBase) => deleteKnowledgeArticle(article),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: knowledgeKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useKnowledgeActivities(articleId: string | null) {
  return useQuery({
    queryKey: knowledgeKeys.activities(articleId ?? ''),
    queryFn: () => fetchKnowledgeActivities(articleId as string),
    enabled: !!articleId,
    staleTime: 30 * 1000,
  });
}
