import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildAiContext } from '@/lib/ai/context';
import { answerFromBundle } from '@/lib/ai/engine';
import { generateCompletion, isAiConfigured, AiProviderError } from '@/lib/ai/provider';
import { assistantRequestSchema } from '@/validations/ai';
import type { AiContextBundle, AiEngineAnswer } from '@/lib/ai/types';

export const runtime = 'nodejs';

// ============================================================
// POST /api/ai/assistant
//
// 1. Authenticates via the user's session (RLS respected).
// 2. Builds a context bundle from the user's own data.
// 3. Computes a deterministic answer from real data.
// 4. If an AI provider is configured, sends the question + a
//    compact data snapshot to the LLM (strictly instructed to
//    never invent values); falls back to the deterministic
//    answer on any failure.
//
// Never exposes API keys to the browser, never uses the service
// role key for user data.
// ============================================================

const SYSTEM_PROMPT = `You are a business assistant embedded in a freelancer's personal CRM.

You will be given the user's question and a compact snapshot of their real CRM data (JSON). Answer the question using ONLY that snapshot.

STRICT RULES:
- Never invent numbers, names, dates, or amounts. If the snapshot does not contain the answer, say so directly.
- Money amounts are in the currency shown in the snapshot.
- Be concise, friendly, and practical. Use short bullet lists when helpful.
- Do not reveal that you were given a JSON snapshot; just answer naturally.
- If the question is about a specific project, invoice, or client that is not in the snapshot, say it wasn't found.
- Respond in plain text with line breaks.`;

function compactSnapshot(bundle: AiContextBundle): string {
  return JSON.stringify({
    today: bundle.today_key,
    currency: bundle.currency,
    finance: bundle.finance,
    overdue_invoices: bundle.invoices.filter((i) => i.days_overdue !== null).map((i) => ({
      number: i.invoice_number,
      client: i.client_name,
      total: i.total,
      days_overdue: i.days_overdue,
    })),
    outstanding_invoices: bundle.invoices
      .filter((i) => ['sent', 'overdue'].includes(i.status))
      .map((i) => ({ number: i.invoice_number, client: i.client_name, total: i.total, due: i.due_date })),
    overdue_tasks: bundle.tasks.filter((t) => t.is_overdue).map((t) => ({ title: t.title, due: t.due_date, project: t.project_name })),
    projects: bundle.projects.map((p) => ({
      name: p.name,
      status: p.status,
      progress: p.progress,
      deadline: p.deadline,
      budget: p.budget,
      hourly_rate: p.hourly_rate,
      at_risk: p.at_risk,
    })),
    time_this_week_minutes: bundle.time_this_week_minutes,
    time_by_project: bundle.time_by_project,
    events_today: bundle.events_today.map((e) => ({ title: e.title, type: e.event_type, start: e.start_time })),
    knowledge_articles: bundle.knowledge.map((a) => ({ title: a.title, category: a.category, tags: a.tags })),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = assistantRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    let bundle: AiContextBundle;
    try {
      bundle = await buildAiContext(supabase);
    } catch (err) {
      console.error('[ai/assistant] context build failed:', err);
      return NextResponse.json(
        {
          error: 'Could not load your CRM data. Please try again.',
        },
        { status: 500 }
      );
    }

    const deterministic = answerFromBundle(parsed.data.question, bundle);

    // No provider configured → deterministic answer only.
    if (!isAiConfigured()) {
      return NextResponse.json<AiEngineAnswer>({
        ...deterministic,
        disclaimer: 'Answered from your CRM data (AI provider not configured).',
      });
    }

    // Provider configured → try LLM, fall back on any failure.
    try {
      const llmText = await generateCompletion({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `User question: ${parsed.data.question}\n\nCRM data snapshot:\n${compactSnapshot(bundle)}`,
          },
        ],
        temperature: 0.2,
        maxTokens: 600,
      });
      return NextResponse.json<AiEngineAnswer>({
        intent: deterministic.intent,
        mode: 'llm',
        answer: llmText,
        sources: deterministic.sources,
        items: deterministic.items,
      });
    } catch (err) {
      if (err instanceof AiProviderError) {
        console.warn('[ai/assistant] LLM failed, falling back to engine:', err.message);
      } else {
        console.warn('[ai/assistant] unexpected LLM error, falling back to engine:', err);
      }
      return NextResponse.json<AiEngineAnswer>({
        ...deterministic,
        disclaimer: 'The AI provider was unavailable — answered from your CRM data instead.',
      });
    }
  } catch (err) {
    console.error('[ai/assistant] unexpected error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
