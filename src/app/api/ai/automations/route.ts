import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildAiContext } from '@/lib/ai/context';
import { runAutomationChecks } from '@/lib/ai/automations';
import { logActivity } from '@/lib/activity';
import type { AutomationCheckResult } from '@/lib/ai/types';

export const runtime = 'nodejs';

// ============================================================
// POST /api/ai/automations
//
// Runs the on-demand automation detections against the user's
// real data and records ONE activity entry summarising the run.
// User-triggered only (dashboard widget) — no background jobs,
// no uncontrolled recurring processes.
// ============================================================

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const bundle = await buildAiContext(supabase);

    const result: AutomationCheckResult = runAutomationChecks({
      today_key: bundle.today_key,
      tasks: bundle.tasks,
      projects: bundle.projects,
      invoices: bundle.invoices,
    });

    // Record one consolidated activity entry for this check run.
    // Best-effort: never fail the check run over activity logging.
    await logActivity({
      entityType: 'automation',
      entityId: user.id,
      action: 'automation_check',
      description: result.summary,
      metadata: {
        overdue_invoices: result.overdue_invoices.length,
        overdue_tasks: result.overdue_tasks.length,
        approaching_deadlines: result.approaching_deadlines.length,
        at_risk_projects: result.at_risk_projects.length,
        total: result.total_attention_items,
      },
    }).catch(() => {});

    return NextResponse.json<AutomationCheckResult>(result);
  } catch (err) {
    console.error('[ai/automations] unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not run automation checks. Please try again.' },
      { status: 500 }
    );
  }
}
