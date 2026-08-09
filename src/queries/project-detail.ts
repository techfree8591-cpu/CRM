import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type {
  Activity,
  Document,
  Invoice,
  Milestone,
  ProjectComment,
  ProjectDependency,
  ProjectDependencyWithProject,
  ProjectWithClient,
  TimeEntry,
} from '@/types/database';
import type {
  MilestoneFormData,
  ProjectCommentFormData,
  ProjectDependencyFormData,
} from '@/validations/project';

const supabase = createClient();
const DOC_BUCKET = 'project-documents';

// ============================================================
// PROJECT DETAIL (project + client name)
// ============================================================

export async function fetchProjectDetail(projectId: string): Promise<ProjectWithClient> {
  const { data, error } = await supabase
    .from('projects')
    .select('*, clients ( id, name, company, email, color, status )')
    .eq('id', projectId)
    .single();

  if (error) {
    console.error('Error fetching project detail:', error);
    throw new Error(error.message);
  }

  const clients = (data.clients as Array<{ id: string; name: string; company: string | null; email: string | null; color: string; status: string }> | { id: string; name: string; company: string | null; email: string | null; color: string; status: string } | null);
  const client = Array.isArray(clients) ? clients[0] : clients;

  return {
    ...data,
    client: client ?? undefined,
  } as ProjectWithClient;
}

// ============================================================
// MILESTONES
// ============================================================

export async function fetchProjectMilestones(projectId: string): Promise<Milestone[]> {
  const { data, error } = await supabase
    .from('milestones')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching milestones:', error);
    throw new Error(error.message);
  }

  return (data || []) as Milestone[];
}

export async function createProjectMilestone(
  projectId: string,
  input: MilestoneFormData
): Promise<Milestone> {
  const { data: milestone, error } = await supabase
    .from('milestones')
    .insert({
      project_id: projectId,
      name: input.name,
      description: input.description || null,
      due_date: input.due_date || null,
      status: input.status,
      completed_at: input.status === 'completed' ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating milestone:', error);
    throw new Error(error.message);
  }

  // Keep the project's overall progress in sync with its milestones.
  await recalculateProjectProgress(projectId).catch((err) => {
    console.warn('Milestone created but progress not synced:', err);
  });

  void logActivity({
    entityType: 'project',
    entityId: projectId,
    action: 'milestone_added',
    description: `Added milestone: ${milestone.name}`,
    metadata: { milestone_id: milestone.id, name: milestone.name },
  });

  return milestone;
}

export async function updateProjectMilestone(
  milestoneId: string,
  input: MilestoneFormData
): Promise<Milestone> {
  const { data: milestone, error } = await supabase
    .from('milestones')
    .update({
      name: input.name,
      description: input.description || null,
      due_date: input.due_date || null,
      status: input.status,
      completed_at: input.status === 'completed' ? new Date().toISOString() : null,
    })
    .eq('id', milestoneId)
    .select()
    .single();

  if (error) {
    console.error('Error updating milestone:', error);
    throw new Error(error.message);
  }

  // Keep the project's overall progress in sync with its milestones.
  await recalculateProjectProgress(milestone.project_id).catch((err) => {
    console.warn('Milestone updated but progress not synced:', err);
  });

  void logActivity({
    entityType: 'project',
    entityId: milestone.project_id,
    action: 'milestone_updated',
    description: `Updated milestone: ${milestone.name}`,
    metadata: { milestone_id: milestone.id, name: milestone.name },
  });

  return milestone;
}

export async function deleteProjectMilestone(milestone: Milestone): Promise<void> {
  const { error } = await supabase
    .from('milestones')
    .delete()
    .eq('id', milestone.id);

  if (error) {
    console.error('Error deleting milestone:', error);
    throw new Error(error.message);
  }

  // Keep the project's overall progress in sync with its milestones.
  await recalculateProjectProgress(milestone.project_id).catch((err) => {
    console.warn('Milestone deleted but progress not synced:', err);
  });

  void logActivity({
    entityType: 'project',
    entityId: milestone.project_id,
    action: 'milestone_deleted',
    description: `Deleted milestone: ${milestone.name}`,
    metadata: { milestone_id: milestone.id, name: milestone.name },
  });
}

/**
 * Recompute a project's progress % from its milestones and persist it.
 * - 100% => project is completed (and completed_at is stamped)
 * - dropping below 100% rolls a completed project back to in_progress
 * - no-op (no write, no activity) when the percentage did not change
 */
export async function recalculateProjectProgress(projectId: string): Promise<number> {
  const [milestonesResult, projectResult] = await Promise.all([
    supabase.from('milestones').select('status').eq('project_id', projectId),
    supabase.from('projects').select('status, progress').eq('id', projectId).single(),
  ]);

  if (milestonesResult.error) {
    console.error('Error listing milestones for progress:', milestonesResult.error);
    throw new Error(milestonesResult.error.message);
  }
  if (projectResult.error) {
    console.error('Error fetching project for progress:', projectResult.error);
    throw new Error(projectResult.error.message);
  }

  const all = (milestonesResult.data || []) as Array<{ status: string }>;
  const current = projectResult.data as { status: string; progress: number } | null;

  if (all.length === 0) {
    return current?.progress ?? 0;
  }

  const completed = all.filter((m) => m.status === 'completed').length;
  const progress = Math.round((completed / all.length) * 100);

  // No change — avoid a pointless write and activity entry.
  if (current && current.progress === progress) {
    return progress;
  }

  const updates: Record<string, unknown> = {
    progress,
    completed_at: progress === 100 ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  if (progress === 100) {
    updates.status = 'completed';
  } else if (current?.status === 'completed') {
    // A milestone was reopened: bring the project back into active work.
    updates.status = 'in_progress';
  }

  const { data: project, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', projectId)
    .select('progress')
    .single();

  if (error) {
    console.error('Error updating project progress:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: projectId,
    action: 'progress_changed',
    description: `Milestone progress updated to ${project.progress}%`,
    metadata: { progress: project.progress },
  });

  return project.progress;
}

// ============================================================
// PROJECT COMMENTS
// ============================================================

export async function fetchProjectComments(projectId: string): Promise<ProjectComment[]> {
  const { data, error } = await supabase
    .from('project_comments')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error fetching project comments:', error);
    throw new Error(error.message);
  }

  return (data || []) as ProjectComment[];
}

export async function createProjectComment(
  projectId: string,
  input: ProjectCommentFormData
): Promise<ProjectComment> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: comment, error } = await supabase
    .from('project_comments')
    .insert({
      user_id: user.id,
      project_id: projectId,
      content: input.content,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating project comment:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: projectId,
    action: 'comment_added',
    description: 'Added a comment',
    metadata: { comment_id: comment.id },
  });

  return comment;
}

export async function updateProjectComment(
  comment: ProjectComment,
  content: string
): Promise<ProjectComment> {
  const { data: updated, error } = await supabase
    .from('project_comments')
    .update({ content, updated_at: new Date().toISOString() })
    .eq('id', comment.id)
    .select()
    .single();

  if (error) {
    console.error('Error updating project comment:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: updated.project_id,
    action: 'comment_updated',
    description: 'Updated a comment',
    metadata: { comment_id: updated.id },
  });

  return updated;
}

export async function deleteProjectComment(comment: ProjectComment): Promise<void> {
  const { error } = await supabase
    .from('project_comments')
    .delete()
    .eq('id', comment.id);

  if (error) {
    console.error('Error deleting project comment:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: comment.project_id,
    action: 'comment_deleted',
    description: 'Deleted a comment',
    metadata: { comment_id: comment.id },
  });
}

// ============================================================
// PROJECT DEPENDENCIES
// project_id            = project that DEPENDS on another
// depends_on_project_id = project being depended upon
// ============================================================

export interface ProjectDependencies {
  dependsOn: ProjectDependencyWithProject[];
  blockedBy: ProjectDependencyWithProject[]; // reverse: projects depending on this one
}

export async function fetchProjectDependencies(projectId: string): Promise<ProjectDependencies> {
  const [dependsOnResult, blockedByResult] = await Promise.all([
    supabase
      .from('project_dependencies')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false }),
    supabase
      .from('project_dependencies')
      .select('*')
      .eq('depends_on_project_id', projectId)
      .order('created_at', { ascending: false }),
  ]);

  if (dependsOnResult.error) {
    console.error('Error fetching project dependencies:', dependsOnResult.error);
    throw new Error(dependsOnResult.error.message);
  }
  if (blockedByResult.error) {
    console.error('Error fetching blocking projects:', blockedByResult.error);
    throw new Error(blockedByResult.error.message);
  }

  return {
    dependsOn: (dependsOnResult.data || []) as ProjectDependencyWithProject[],
    blockedBy: (blockedByResult.data || []) as ProjectDependencyWithProject[],
  };
}

export async function createProjectDependency(
  projectId: string,
  input: ProjectDependencyFormData
): Promise<ProjectDependency> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: dependency, error } = await supabase
    .from('project_dependencies')
    .insert({
      user_id: user.id,
      project_id: projectId,
      depends_on_project_id: input.depends_on_project_id,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating project dependency:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: projectId,
    action: 'dependency_added',
    description: 'Added a project dependency',
    metadata: { dependency_id: dependency.id, depends_on_project_id: dependency.depends_on_project_id },
  });

  return dependency;
}

export async function deleteProjectDependency(dependency: ProjectDependency): Promise<void> {
  const { error } = await supabase
    .from('project_dependencies')
    .delete()
    .eq('id', dependency.id);

  if (error) {
    console.error('Error deleting project dependency:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: dependency.project_id,
    action: 'dependency_deleted',
    description: 'Removed a project dependency',
    metadata: { dependency_id: dependency.id },
  });
}

// ============================================================
// ACTIVITY TIMELINE (project-scoped)
// ============================================================

export async function fetchProjectActivities(projectId: string): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'project')
    .eq('entity_id', projectId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Error fetching project activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

// ============================================================
// LINKED INVOICES
// ============================================================

export async function fetchProjectInvoices(projectId: string): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching project invoices:', error);
    throw new Error(error.message);
  }

  return (data || []) as Invoice[];
}

// ============================================================
// LINKED TIME ENTRIES
// ============================================================

export async function fetchProjectTimeEntries(projectId: string): Promise<TimeEntry[]> {
  const { data, error } = await supabase
    .from('time_entries')
    .select('*')
    .eq('project_id', projectId)
    .order('start_time', { ascending: false })
    .limit(200);

  if (error) {
    console.error('Error fetching project time entries:', error);
    throw new Error(error.message);
  }

  return (data || []) as TimeEntry[];
}

// ============================================================
// DOCUMENTS (Supabase Storage — private bucket, signed URLs)
// ============================================================

export async function fetchProjectDocuments(projectId: string): Promise<Document[]> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching project documents:', error);
    throw new Error(error.message);
  }

  return (data || []) as Document[];
}

export async function uploadProjectDocument(projectId: string, file: File): Promise<Document> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(DOC_BUCKET)
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (uploadError) {
    console.error('Error uploading project document:', uploadError);
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  const { data: doc, error } = await supabase
    .from('documents')
    .insert({
      user_id: user.id,
      project_id: projectId,
      name: file.name,
      file_url: path,
      file_type: file.type || null,
      file_size: file.size,
      folder: '/',
    })
    .select()
    .single();

  if (error) {
    console.error('Error saving document record:', error);
    // Best-effort cleanup of the orphaned object
    await supabase.storage.from(DOC_BUCKET).remove([path]).catch(() => {});
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'project',
    entityId: projectId,
    action: 'document_added',
    description: `Uploaded document: ${file.name}`,
    metadata: { document_id: doc.id, name: file.name, size: file.size },
  });

  return doc;
}

export async function deleteProjectDocument(doc: Document): Promise<void> {
  // Remove the object first; the row delete is the source of truth.
  const { error: storageError } = await supabase.storage
    .from(DOC_BUCKET)
    .remove([doc.file_url]);

  const { error } = await supabase.from('documents').delete().eq('id', doc.id);

  if (error) {
    console.error('Error deleting document record:', error);
    throw new Error(error.message);
  }

  if (storageError) {
    console.warn('Document row deleted but storage object may remain:', storageError.message);
  }

  if (doc.project_id) {
    void logActivity({
      entityType: 'project',
      entityId: doc.project_id,
      action: 'document_deleted',
      description: `Deleted document: ${doc.name}`,
      metadata: { document_id: doc.id, name: doc.name },
    });
  }
}

/** Generate a short-lived signed URL for a private project document. */
export async function getProjectDocumentSignedUrl(doc: Document): Promise<string> {
  const { data, error } = await supabase.storage
    .from(DOC_BUCKET)
    .createSignedUrl(doc.file_url, 3600);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Could not generate download link');
  }

  return data.signedUrl;
}
