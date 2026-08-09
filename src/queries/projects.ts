import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type { Project } from '@/types/database';
import type { ProjectFormData } from '@/validations/project';

const supabase = createClient();

// Fetch all projects for the current user
export async function fetchProjects(): Promise<Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching projects:', error);
    throw new Error(error.message);
  }

  return data || [];
}

// Fetch a single project by ID
export async function fetchProject(id: string): Promise<Project | null> {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching project:', error);
    throw new Error(error.message);
  }

  return data;
}

// Create a new project
export async function createProjectRecord(data: ProjectFormData): Promise<Project> {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Not authenticated');
  }

  const { data: newProject, error } = await supabase
    .from('projects')
    .insert({
      user_id: user.id,
      name: data.name,
      description: data.description || null,
      client_id: data.client_id || null,
      status: data.status,
      priority: data.priority,
      budget: data.budget ? parseFloat(data.budget) : null,
      hourly_rate: data.hourly_rate ? parseFloat(data.hourly_rate) : null,
      start_date: data.start_date || null,
      deadline: data.deadline || null,
      progress: data.progress,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating project:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: newProject.id,
    action: 'created',
    description: `Created project ${newProject.name}`,
    metadata: { name: newProject.name },
  });

  return newProject;
}

// Update an existing project
export async function updateProjectRecord(id: string, data: ProjectFormData): Promise<Project> {
  const { data: updatedProject, error } = await supabase
    .from('projects')
    .update({
      name: data.name,
      description: data.description || null,
      client_id: data.client_id || null,
      status: data.status,
      priority: data.priority,
      budget: data.budget ? parseFloat(data.budget) : null,
      hourly_rate: data.hourly_rate ? parseFloat(data.hourly_rate) : null,
      start_date: data.start_date || null,
      deadline: data.deadline || null,
      progress: data.progress,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating project:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: updatedProject.id,
    action: 'updated',
    description: `Updated project ${updatedProject.name}`,
    metadata: { name: updatedProject.name },
  });

  return updatedProject;
}

// Delete a project
export async function deleteProjectRecord(id: string): Promise<void> {
  // Capture the name first so the activity log stays readable
  const { data: existing } = await supabase
    .from('projects')
    .select('name')
    .eq('id', id)
    .maybeSingle();

  const { error } = await supabase
    .from('projects')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error deleting project:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: id,
    action: 'deleted',
    description: `Deleted project ${existing?.name ?? '(unknown)'}`,
    metadata: { name: existing?.name ?? null },
  });
}

// Update project status only
export async function updateProjectStatus(id: string, status: Project['status']): Promise<Project> {
  const updates: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  };

  // Auto-update progress based on status
  if (status === 'completed') {
    updates.progress = 100;
    updates.completed_at = new Date().toISOString();
  } else if (status === 'not_started') {
    updates.progress = 0;
  }

  const { data: updatedProject, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating project status:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: updatedProject.id,
    action: 'status_changed',
    description: `${updatedProject.name} moved to ${status}`,
    metadata: { name: updatedProject.name, status },
  });

  return updatedProject;
}

// Update project progress only
export async function updateProjectProgress(id: string, progress: number): Promise<Project> {
  const updates: Record<string, unknown> = {
    progress,
    updated_at: new Date().toISOString(),
  };

  // Auto-complete if progress is 100
  if (progress === 100) {
    updates.status = 'completed';
    updates.completed_at = new Date().toISOString();
  }

  const { data: updatedProject, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating project progress:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: updatedProject.id,
    action: 'progress_changed',
    description: `${updatedProject.name} progress set to ${progress}%`,
    metadata: { name: updatedProject.name, progress },
  });

  return updatedProject;
}
