import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types/database';

const supabase = createClient();

// Fetch profile for current user
export async function fetchProfile(): Promise<Profile | null> {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      // User not authenticated, this is expected during initial load
      return null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error) {
      // PGRST116 = "Row not found" - profile doesn't exist yet (expected for new users)
      // PGRST301 = "No rows found" - also means profile doesn't exist
      if (error.code === 'PGRST116' || error.code === 'PGRST301' || error.message?.includes('not found')) {
        return null;
      }
      // Other errors - log but don't throw, return null instead
      console.warn('Profile query warning:', error.message);
      return null;
    }

    return data;
  } catch (err) {
    // Catch any unexpected errors (network issues, etc.)
    console.warn('Profile fetch warning:', err);
    return null;
  }
}

// Check if profile is complete (has required fields)
export function isProfileComplete(profile: Profile | null): boolean {
  if (!profile) return false;
  return !!(profile.full_name && profile.full_name.trim());
}

// Create or update profile
export async function upsertProfile(data: {
  full_name: string;
  company_name?: string;
  job_title?: string;
  phone?: string;
  website?: string;
  timezone?: string;
  currency?: string;
}): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Not authenticated');
  }

  const profileData = {
    id: user.id,
    email: user.email || '',
    full_name: data.full_name,
    company_name: data.company_name || null,
    job_title: data.job_title || null,
    phone: data.phone || null,
    website: data.website || null,
    timezone: data.timezone || 'UTC',
    currency: data.currency || 'USD',
    updated_at: new Date().toISOString(),
  };

  const { data: profile, error } = await supabase
    .from('profiles')
    .upsert(profileData, { onConflict: 'id' })
    .select()
    .single();

  if (error) {
    console.error('Error upserting profile:', error);
    throw new Error(error.message);
  }

  return profile;
}

// Update profile
export async function updateProfile(data: Partial<Profile>): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Not authenticated');
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .update({
      ...data,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)
    .select()
    .single();

  if (error) {
    console.error('Error updating profile:', error);
    throw new Error(error.message);
  }

  return profile;
}
