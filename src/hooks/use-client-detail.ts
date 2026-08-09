'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchClientRevenue,
  fetchClientActivities,
  fetchClientNotes,
  createClientNote,
  deleteClientNote,
  fetchClientContracts,
  createClientContract,
  deleteClientContract,
  fetchClientDocuments,
  uploadClientDocument,
  deleteClientDocument,
} from '@/queries/client-detail';
import type { Note, Contract, Document } from '@/types/database';
import type { ClientNoteFormData, ClientContractFormData } from '@/validations/client';
import { dashboardKeys } from '@/hooks/use-dashboard';

// Query keys
export const clientDetailKeys = {
  detail: (clientId: string) => ['client-detail', clientId] as const,
  revenue: (clientId: string) => [...clientDetailKeys.detail(clientId), 'revenue'] as const,
  activities: (clientId: string) => [...clientDetailKeys.detail(clientId), 'activities'] as const,
  notes: (clientId: string) => [...clientDetailKeys.detail(clientId), 'notes'] as const,
  contracts: (clientId: string) => [...clientDetailKeys.detail(clientId), 'contracts'] as const,
  documents: (clientId: string) => [...clientDetailKeys.detail(clientId), 'documents'] as const,
};

// ---------------- Revenue ----------------

export function useClientRevenue(clientId: string | null) {
  return useQuery({
    queryKey: clientDetailKeys.revenue(clientId ?? ''),
    queryFn: () => fetchClientRevenue(clientId as string),
    enabled: !!clientId,
    staleTime: 60 * 1000,
  });
}

// ---------------- Activity timeline ----------------

export function useClientActivities(clientId: string | null) {
  return useQuery({
    queryKey: clientDetailKeys.activities(clientId ?? ''),
    queryFn: () => fetchClientActivities(clientId as string),
    enabled: !!clientId,
    staleTime: 30 * 1000,
  });
}

// ---------------- Notes ----------------

export function useClientNotes(clientId: string | null) {
  return useQuery({
    queryKey: clientDetailKeys.notes(clientId ?? ''),
    queryFn: () => fetchClientNotes(clientId as string),
    enabled: !!clientId,
    staleTime: 30 * 1000,
  });
}

export function useCreateClientNote(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ClientNoteFormData) => createClientNote(clientId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.notes(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteClientNote(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (note: Note) => deleteClientNote(note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.notes(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Contracts ----------------

export function useClientContracts(clientId: string | null) {
  return useQuery({
    queryKey: clientDetailKeys.contracts(clientId ?? ''),
    queryFn: () => fetchClientContracts(clientId as string),
    enabled: !!clientId,
    staleTime: 30 * 1000,
  });
}

export function useCreateClientContract(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ClientContractFormData) => createClientContract(clientId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.contracts(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteClientContract(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contract: Contract) => deleteClientContract(contract),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.contracts(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Documents ----------------

export function useClientDocuments(clientId: string | null) {
  return useQuery({
    queryKey: clientDetailKeys.documents(clientId ?? ''),
    queryFn: () => fetchClientDocuments(clientId as string),
    enabled: !!clientId,
    staleTime: 30 * 1000,
  });
}

export function useUploadClientDocument(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (file: File) => uploadClientDocument(clientId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.documents(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteClientDocument(clientId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (doc: Document) => deleteClientDocument(doc),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.documents(clientId) });
      queryClient.invalidateQueries({ queryKey: clientDetailKeys.activities(clientId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

