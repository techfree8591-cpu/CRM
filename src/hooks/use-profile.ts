'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchProfile,
  upsertProfile,
  updateProfile,
  isProfileComplete,
} from '@/queries/profile';
import type { Profile } from '@/types/database';

// Query keys
export const profileKeys = {
  all: ['profile'] as const,
  current: () => [...profileKeys.all, 'current'] as const,
};

// Hook to fetch current user's profile
export function useProfile() {
  return useQuery({
    queryKey: profileKeys.current(),
    queryFn: fetchProfile,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

// Hook to check if profile is complete
export function useProfileComplete() {
  const { data: profile, isLoading } = useProfile();

  return {
    isComplete: isProfileComplete(profile ?? null),
    isLoading,
    profile,
  };
}

// Hook to create/update profile
export function useUpsertProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      full_name: string;
      company_name?: string;
      job_title?: string;
      phone?: string;
      website?: string;
      timezone?: string;
      currency?: string;
    }) => upsertProfile(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.current() });
    },
  });
}

// Hook to update profile
export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Partial<Profile>) => updateProfile(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.current() });
    },
  });
}
