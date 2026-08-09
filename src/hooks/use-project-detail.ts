'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchProjectDetail,
  fetchProjectMilestones,
  createProjectMilestone,
  updateProjectMilestone,
  deleteProjectMilestone,
  recalculateProjectProgress,
  fetchProjectComments,
  createProjectComment,
  updateProjectComment,
  deleteProjectComment,
  fetchProjectDependencies,
  createProjectDependency,
  deleteProjectDependency,
  fetchProjectActivities,
  fetchProjectInvoices,
  fetchProjectTimeEntries,
  fetchProjectDocuments,
  uploadProjectDocument,
  deleteProjectDocument,
} from '@/queries/project-detail';
import type {
  Document,
  Milestone,
  ProjectComment,
  ProjectDependency,
} from '@/types/database';
import type {
  MilestoneFormData,
  ProjectCommentFormData,
  ProjectDependencyFormData,
} from '@/validations/project';
import { projectKeys } from '@/hooks/use-projects';
import { dashboardKeys } from '@/hooks/use-dashboard';

// Query keys
export const projectDetailKeys = {
  detail: (projectId: string) => ['project-detail', projectId] as const,
  milestones: (projectId: string) => [...projectDetailKeys.detail(projectId), 'milestones'] as const,
  comments: (projectId: string) => [...projectDetailKeys.detail(projectId), 'comments'] as const,
  dependencies: (projectId: string) => [...projectDetailKeys.detail(projectId), 'dependencies'] as const,
  activities: (projectId: string) => [...projectDetailKeys.detail(projectId), 'activities'] as const,
  invoices: (projectId: string) => [...projectDetailKeys.detail(projectId), 'invoices'] as const,
  timeEntries: (projectId: string) => [...projectDetailKeys.detail(projectId), 'time-entries'] as const,
  documents: (projectId: string) => [...projectDetailKeys.detail(projectId), 'documents'] as const,
};

// ---------------- Project detail ----------------

export function useProjectDetail(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.detail(projectId ?? ''),
    queryFn: () => fetchProjectDetail(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

// ---------------- Milestones ----------------

export function useProjectMilestones(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.milestones(projectId ?? ''),
    queryFn: () => fetchProjectMilestones(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

export function useCreateProjectMilestone(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: MilestoneFormData) => createProjectMilestone(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.milestones(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.detail(projectId) });
    },
  });
}

export function useUpdateProjectMilestone(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: MilestoneFormData }) =>
      updateProjectMilestone(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.milestones(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteProjectMilestone(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (milestone: Milestone) => deleteProjectMilestone(milestone),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.milestones(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

/** Recompute project progress from its milestones (used after status changes/deletes). */
export function useRecalculateProjectProgress(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => recalculateProjectProgress(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Comments ----------------

export function useProjectComments(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.comments(projectId ?? ''),
    queryFn: () => fetchProjectComments(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

export function useCreateProjectComment(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ProjectCommentFormData) => createProjectComment(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.comments(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateProjectComment(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ comment, content }: { comment: ProjectComment; content: string }) =>
      updateProjectComment(comment, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.comments(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteProjectComment(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (comment: ProjectComment) => deleteProjectComment(comment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.comments(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Dependencies ----------------

export function useProjectDependencies(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.dependencies(projectId ?? ''),
    queryFn: () => fetchProjectDependencies(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

export function useCreateProjectDependency(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ProjectDependencyFormData) => createProjectDependency(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.dependencies(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteProjectDependency(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dependency: ProjectDependency) => deleteProjectDependency(dependency),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.dependencies(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Activity timeline ----------------

export function useProjectActivities(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.activities(projectId ?? ''),
    queryFn: () => fetchProjectActivities(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

// ---------------- Linked invoices ----------------

export function useProjectInvoices(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.invoices(projectId ?? ''),
    queryFn: () => fetchProjectInvoices(projectId as string),
    enabled: !!projectId,
    staleTime: 60 * 1000,
  });
}

// ---------------- Linked time entries ----------------

export function useProjectTimeEntries(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.timeEntries(projectId ?? ''),
    queryFn: () => fetchProjectTimeEntries(projectId as string),
    enabled: !!projectId,
    staleTime: 60 * 1000,
  });
}

// ---------------- Documents ----------------

export function useProjectDocuments(projectId: string | null) {
  return useQuery({
    queryKey: projectDetailKeys.documents(projectId ?? ''),
    queryFn: () => fetchProjectDocuments(projectId as string),
    enabled: !!projectId,
    staleTime: 30 * 1000,
  });
}

export function useUploadProjectDocument(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (file: File) => uploadProjectDocument(projectId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.documents(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteProjectDocument(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (doc: Document) => deleteProjectDocument(doc),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.documents(projectId) });
      queryClient.invalidateQueries({ queryKey: projectDetailKeys.activities(projectId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
