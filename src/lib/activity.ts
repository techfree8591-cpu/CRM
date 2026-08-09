import { createClient } from '@/lib/supabase/client';

const supabase = createClient();

// ============================================================
// ACTIVITY LOG
// Fire-and-forget audit logging for the `activities` table.
// Used by mutations to feed the dashboard "Recent Activity"
// widget and per-entity timelines (Phase 3.2/3.3).
//
// Never throws: a failed log must not break the primary write.
// ============================================================

export interface ActivityInput {
  entityType: 'client' | 'project' | 'task' | 'invoice' | 'expense' | 'time_entry' | 'milestone' | 'note' | 'contract' | 'document' | 'calendar_event' | 'knowledge' | 'automation';
  entityId: string;
  action: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(input: ActivityInput): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    await supabase.from('activities').insert({
      user_id: user.id,
      entity_type: input.entityType,
      entity_id: input.entityId,
      action: input.action,
      description: input.description ?? null,
      metadata: input.metadata ?? {},
    });
  } catch (err) {
    console.warn('[activity] failed to log activity:', err);
  }
}
