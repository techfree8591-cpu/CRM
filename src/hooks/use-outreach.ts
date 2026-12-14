'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchLeads,
  fetchLead,
  fetchCampaigns,
  updateLeadStatus,
  convertLeadToClient,
} from '@/queries/outreach';
import { clientKeys } from '@/hooks/use-clients';
import { dashboardKeys } from '@/hooks/use-dashboard';
import type { LeadStatus } from '@/types/outreach';

export const outreachKeys = {
  all: ['outreach'] as const,
  leads: () => [...outreachKeys.all, 'leads'] as const,
  lead: (id: string) => [...outreachKeys.all, 'lead', id] as const,
  campaigns: () => [...outreachKeys.all, 'campaigns'] as const,
};

export function useOutreachLeads() {
  return useQuery({
    queryKey: outreachKeys.leads(),
    queryFn: fetchLeads,
    staleTime: 30 * 1000,
  });
}

export function useOutreachLead(id: string) {
  return useQuery({
    queryKey: outreachKeys.lead(id),
    queryFn: () => fetchLead(id),
    enabled: !!id,
  });
}

export function useOutreachCampaigns() {
  return useQuery({
    queryKey: outreachKeys.campaigns(),
    queryFn: fetchCampaigns,
    staleTime: 30 * 1000,
  });
}

export function useLeadTags() {
  return useQuery({
    queryKey: [...outreachKeys.all, 'tags'],
    queryFn: async () => {
      const { fetchLeadTags, fetchLeadTagAssignments } = await import('@/queries/outreach');
      const [tags, assignments] = await Promise.all([
        fetchLeadTags(),
        fetchLeadTagAssignments(),
      ]);
      return { tags, assignments };
    },
    staleTime: 30 * 1000,
  });
}

export function useWeightedOutreachPipeline() {
  return useQuery({
    queryKey: [...outreachKeys.all, 'weighted-pipeline'],
    queryFn: async () => {
      const { fetchWeightedPipeline } = await import('@/queries/outreach');
      return fetchWeightedPipeline();
    },
    staleTime: 30 * 1000,
  });
}

export function useUpdateLeadStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) =>
      updateLeadStatus(id, status),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
      queryClient.invalidateQueries({ queryKey: outreachKeys.lead(variables.id) });
    },
  });
}

/**
 * 1-click lead -> client conversion. Invalidates outreach leads plus the
 * CRM clients/projects lists and dashboard aggregates on success.
 */
export function useConvertLeadToClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, createProject }: { leadId: string; createProject?: boolean }) =>
      convertLeadToClient(leadId, { createProject }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
      queryClient.invalidateQueries({ queryKey: outreachKeys.lead(variables.leadId) });
      queryClient.invalidateQueries({ queryKey: clientKeys.lists() });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
