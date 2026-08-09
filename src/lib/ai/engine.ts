// ============================================================
// DETERMINISTIC ANSWER ENGINE (pure)
//
// Classifies the user's question into an intent and answers it
// using ONLY the real values in the context bundle. Never
// invents numbers, names, or dates. When the data cannot answer
// the question, the engine says so explicitly.
//
// This is the fallback that keeps the assistant fully functional
// (and 100% truthful) when no AI provider is configured.
// ============================================================

import { format, parseISO } from 'date-fns';
import type { AiContextBundle, AiEngineAnswer, AiListItem } from './types';
import { computeDailyPriorities } from './priorities';
import { runAutomationChecks } from './automations';

export type AiIntent =
  | 'earnings_month'
  | 'earnings_overview'
  | 'clients_owe'
  | 'projects_behind'
  | 'hours_week'
  | 'project_time'
  | 'tasks_overdue'
  | 'work_today'
  | 'invoices_overdue'
  | 'project_profitability'
  | 'knowledge'
  | 'overview'
  | 'help';

export interface ClassifiedQuestion {
  intent: AiIntent;
  /** Project name extracted for profitability questions. */
  project_name?: string;
}

const intentPatterns: Array<{ intent: AiIntent; patterns: RegExp[] }> = [
  {
    intent: 'project_profitability',
    patterns: [
      /profit(able|ability)?\s*(of|for|on)?\s*(.+)?/i,
      /how\s+(profitable|is)\s+(project\s+)?(.+)/i,
      /margin/i,
    ],
  },
  {
    intent: 'invoices_overdue',
    patterns: [
      /which\s+invoices?\s+(are\s+)?overdue/i,
      /overdue\s+invoices?/i,
      /invoices?\s+overdue/i,
    ],
  },
  {
    intent: 'clients_owe',
    patterns: [
      /clients?\s+owe/i,
      /who\s+owes/i,
      /owe\s+me\s+money/i,
      /outstanding\s+(from\s+)?clients/i,
    ],
  },
  {
    intent: 'tasks_overdue',
    patterns: [
      /tasks?\s+(are\s+)?overdue/i,
      /overdue\s+tasks?/i,
      /what\s+tasks?\s+are\s+late/i,
    ],
  },
  {
    intent: 'work_today',
    patterns: [
      /work\s+on\s+today/i,
      /should\s+i\s+(work|do)\s+today/i,
      /today'?s\s+priorit/i,
      /plan\s+for\s+today/i,
      /what\s+should\s+i\s+do/i,
      /priorities?\s+for\s+today/i,
    ],
  },
  {
    intent: 'hours_week',
    patterns: [
      /hours\s+this\s+week/i,
      /how\s+many\s+hours/i,
      /hours\s+did\s+i\s+(track|log|work)/i,
      /time\s+this\s+week/i,
    ],
  },
  {
    intent: 'project_time',
    patterns: [
      /project\s+is\s+taking\s+the\s+most\s+time/i,
      /most\s+time/i,
      /time\s+on\s+each\s+project/i,
    ],
  },
  {
    intent: 'projects_behind',
    patterns: [
      /projects?\s+behind\s+schedule/i,
      /behind\s+schedule/i,
      /at\s+risk/i,
      /falling\s+behind/i,
    ],
  },
  {
    intent: 'earnings_month',
    patterns: [
      /earn(ed)?\s+this\s+month/i,
      /how\s+much\s+did\s+i\s+earn/i,
      /revenue\s+this\s+month/i,
      /income\s+this\s+month/i,
      /made\s+this\s+month/i,
    ],
  },
  {
    intent: 'knowledge',
    patterns: [
      /knowledge/i,
      /articles?/i,
      /remember/i,
      /look\s+up/i,
      /do\s+i\s+have\s+anything/i,
      /saved\s+notes/i,
    ],
  },
  {
    intent: 'overview',
    patterns: [
      /business\s+overview/i,
      /how\s+is\s+my\s+business/i,
      /summary\s+of\s+everything/i,
      /overall\s+(status|health)/i,
      /give\s+me\s+an?\s+overview/i,
    ],
  },
  {
    intent: 'earnings_overview',
    patterns: [
      /revenue\s+(this\s+)?year/i,
      /earn(ed)?\s+this\s+year/i,
      /total\s+revenue/i,
    ],
  },
];

export function classifyQuestion(question: string, bundle: AiContextBundle): ClassifiedQuestion {
  const q = question.trim();

  // Profitability needs a project name — try to match against real projects first.
  if (/profit|profitable|margin/i.test(q)) {
    const named = bundle.projects.find((p) =>
      q.toLowerCase().includes(p.name.toLowerCase())
    );
    return {
      intent: 'project_profitability',
      project_name: named?.name,
    };
  }

  for (const { intent, patterns } of intentPatterns) {
    if (patterns.some((re) => re.test(q))) return { intent };
  }

  return { intent: 'help' };
}

function currency(amount: number, code: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code,
    maximumFractionDigits: 0,
  }).format(amount);
}

function hoursLabel(minutes: number): string {
  const h = Math.round((minutes / 60) * 10) / 10;
  return `${h}h`;
}

function monthLabel(dateKey: string): string {
  try {
    return format(parseISO(`${dateKey}-01`), 'MMMM');
  } catch {
    return dateKey;
  }
}

// ------------------------------------------------------------
// INTENT HANDLERS
// ------------------------------------------------------------

function answerEarningsMonth(b: AiContextBundle): AiEngineAnswer {
  const f = b.finance;
  const items: AiListItem[] = [];
  if (f.revenueThisMonth > 0) {
    items.push({
      id: 'revenue-month',
      kind: 'invoice',
      title: `Revenue this month`,
      reason: `${currency(f.revenueThisMonth, b.currency)} from paid invoices in ${monthLabel(b.today_key)}`,
      action: null,
      severity: 'info',
    });
  }
  return {
    intent: 'earnings_month',
    mode: 'engine',
    answer: `You earned ${currency(f.revenueThisMonth, b.currency)} this month (paid invoices, cash basis).\nExpenses this month: ${currency(f.expensesThisMonth, b.currency)} → net ${currency(f.profitThisMonth, b.currency)}.\nAll-time revenue: ${currency(f.revenueAllTime, b.currency)}.`,
    sources: ['invoices', 'expenses'],
    items,
  };
}

function answerEarningsOverview(b: AiContextBundle): AiEngineAnswer {
  const f = b.finance;
  return {
    intent: 'earnings_overview',
    mode: 'engine',
    answer: `All-time revenue: ${currency(f.revenueAllTime, b.currency)} from ${f.collected > 0 ? 'paid invoices' : 'no paid invoices yet'}.\nThis month: ${currency(f.revenueThisMonth, b.currency)}.\nOutstanding: ${currency(f.outstandingTotal, b.currency)} across ${f.outstandingCount} invoice${f.outstandingCount === 1 ? '' : 's'}, of which ${currency(f.overdueTotal, b.currency)} (${f.overdueCount}) is overdue.`,
    sources: ['invoices'],
    items: [],
  };
}

function answerClientsOwe(b: AiContextBundle): AiEngineAnswer {
  const byClient = new Map<string, { total: number; count: number; name: string }>();
  for (const inv of b.invoices) {
    // Only unpaid (sent/overdue) invoices count as "owe money".
    if (inv.status !== 'sent' && inv.status !== 'overdue') continue;
    const name = inv.client_name ?? 'Unknown client';
    const entry = byClient.get(name) ?? { total: 0, count: 0, name };
    entry.total += inv.total;
    entry.count += 1;
    byClient.set(name, entry);
  }

  const list = [...byClient.values()].sort((a, b) => b.total - a.total);
  const items: AiListItem[] = list.map((c) => ({
    id: `client-${c.name}`,
    kind: 'invoice',
    title: c.name,
    reason: `${currency(c.total, b.currency)} outstanding across ${c.count} invoice${c.count === 1 ? '' : 's'}`,
    action: 'Follow up on outstanding invoices.',
    severity: 'warning',
  }));

  return {
    intent: 'clients_owe',
    mode: 'engine',
    answer:
      list.length === 0
        ? `No clients currently owe you money.`
        : `Clients who owe you money (${currency(b.finance.outstandingTotal, b.currency)} total):\n${list.map((c) => `- ${c.name}: ${currency(c.total, b.currency)} (${c.count} invoice${c.count === 1 ? '' : 's'})`).join('\n')}`,
    sources: ['invoices', 'clients'],
    items,
  };
}

function answerProjectsBehind(b: AiContextBundle): AiEngineAnswer {
  const atRisk = b.projects.filter((p) => p.at_risk);
  const items: AiListItem[] = atRisk.map((p) => ({
    id: `project-${p.id}`,
    kind: 'project',
    title: p.name,
    reason: `${p.progress}% complete with ${p.days_to_deadline !== null && p.days_to_deadline < 0 ? `deadline passed ${Math.abs(p.days_to_deadline)} day${Math.abs(p.days_to_deadline) === 1 ? '' : 's'} ago` : `${p.days_to_deadline ?? '?'} day${p.days_to_deadline === 1 ? '' : 's'} to deadline`}`,
    action: 'Prioritise remaining work or renegotiate the deadline.',
    severity: 'warning',
  }));

  return {
    intent: 'projects_behind',
    mode: 'engine',
    answer:
      atRisk.length === 0
        ? `No projects are behind schedule or at risk right now.`
        : `Projects that need attention:\n${atRisk.map((p) => `- ${p.name} (${p.progress}% complete, ${p.days_to_deadline !== null && p.days_to_deadline < 0 ? `deadline passed by ${Math.abs(p.days_to_deadline)}d` : `${p.days_to_deadline ?? '?'}d to deadline`})`).join('\n')}`,
    sources: ['projects', 'tasks'],
    items,
  };
}

function answerHoursWeek(b: AiContextBundle): AiEngineAnswer {
  return {
    intent: 'hours_week',
    mode: 'engine',
    answer: `You tracked ${hoursLabel(b.time_this_week_minutes)} this week.`,
    sources: ['time_entries'],
    items: [],
  };
}

function answerProjectTime(b: AiContextBundle): AiEngineAnswer {
  const sorted = [...b.time_by_project].sort((a, b2) => b2.minutes - a.minutes);
  const items: AiListItem[] = sorted.slice(0, 5).map((p, i) => ({
    id: `time-${p.project_id ?? 'unassigned'}`,
    kind: 'project',
    title: p.project_name ?? 'Unassigned time',
    reason: `${hoursLabel(p.minutes)} tracked${i === 0 ? ' — most so far' : ''}`,
    action: null,
    severity: i === 0 ? 'warning' : 'info',
  }));

  return {
    intent: 'project_time',
    mode: 'engine',
    answer:
      sorted.length === 0
        ? `No tracked time yet this week.`
        : `Time by project this week:\n${sorted.map((p) => `- ${p.project_name ?? 'Unassigned'}: ${hoursLabel(p.minutes)}`).join('\n')}`,
    sources: ['time_entries', 'projects'],
    items,
  };
}

function answerTasksOverdue(b: AiContextBundle): AiEngineAnswer {
  const overdue = b.tasks.filter((t) => t.is_overdue);
  const items: AiListItem[] = overdue.map((t) => ({
    id: `task-${t.id}`,
    kind: 'task',
    title: t.title,
    reason: `Was due ${t.due_date}${t.project_name ? ` · ${t.project_name}` : ''}`,
    action: 'Complete or reschedule.',
    severity: 'warning',
  }));

  return {
    intent: 'tasks_overdue',
    mode: 'engine',
    answer:
      overdue.length === 0
        ? `No overdue tasks. 🎉`
        : `Overdue tasks (${overdue.length}):\n${overdue.map((t) => `- ${t.title} (due ${t.due_date})`).join('\n')}`,
    sources: ['tasks'],
    items,
  };
}

function answerWorkToday(b: AiContextBundle): AiEngineAnswer {
  const priorities = computeDailyPriorities(
    {
      today_key: b.today_key,
      tasks: b.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        due_date: t.due_date,
        project_name: t.project_name,
      })),
      projects: b.projects.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        deadline: p.deadline,
        progress: p.progress,
        client_name: p.client_name,
      })),
      invoices: b.invoices.map((i) => ({
        id: i.id,
        invoice_number: i.invoice_number,
        status: i.status,
        due_date: i.due_date,
        total: i.total,
        client_name: i.client_name,
      })),
      events: b.events_today.map((e) => ({
        id: e.id,
        title: e.title,
        event_type: e.event_type,
        start_time: e.start_time,
      })),
    },
    6
  );

  return {
    intent: 'work_today',
    mode: 'engine',
    answer:
      priorities.length === 0
        ? `Nothing urgent today — enjoy the clear calendar.`
        : `Your priorities for today:\n${priorities.map((p, i) => `${i + 1}. ${p.title} — ${p.reason}`).join('\n')}`,
    sources: ['tasks', 'projects', 'invoices', 'calendar_events'],
    items: priorities,
  };
}

function answerInvoicesOverdue(b: AiContextBundle): AiEngineAnswer {
  const overdue = b.invoices.filter((inv) => inv.days_overdue !== null);
  const items: AiListItem[] = overdue.map((inv) => ({
    id: `invoice-${inv.id}`,
    kind: 'invoice',
    title: `${inv.invoice_number} · ${inv.client_name ?? 'Unknown client'}`,
    reason: `${inv.days_overdue} day${inv.days_overdue === 1 ? '' : 's'} overdue · ${currency(inv.total, b.currency)}`,
    action: 'Send a payment reminder.',
    severity: (inv.days_overdue ?? 0) >= 7 ? 'critical' : 'warning',
  }));

  return {
    intent: 'invoices_overdue',
    mode: 'engine',
    answer:
      overdue.length === 0
        ? `No overdue invoices.`
        : `Overdue invoices (${currency(b.finance.overdueTotal, b.currency)}):\n${overdue.map((inv) => `- ${inv.invoice_number} (${inv.client_name ?? 'Unknown'}): ${currency(inv.total, b.currency)}, ${inv.days_overdue}d overdue`).join('\n')}`,
    sources: ['invoices'],
    items,
  };
}

function answerProjectProfitability(b: AiContextBundle, projectName?: string): AiEngineAnswer {
  const project = projectName
    ? b.projects.find((p) => p.name.toLowerCase() === projectName.toLowerCase())
    : undefined;

  if (!project) {
    const withData = b.projects.filter((p) => p.budget !== null || p.hourly_rate !== null);
    return {
      intent: 'project_profitability',
      mode: 'engine',
      answer:
        withData.length === 0
          ? `I don't have budget or rate data for any project to estimate profitability.`
          : `Tell me which project you mean. Projects with financial data:\n${withData.map((p) => `- ${p.name}`).join('\n')}`,
      sources: ['projects'],
      items: [],
    };
  }

  // Revenue: paid invoices linked to the project.
  const revenue = b.invoices
    .filter((i) => i.status === 'paid' && i.project_id === project.id)
    .reduce((s, i) => s + i.total, 0);

  const lines: string[] = [];
  if (project.budget !== null) {
    lines.push(`Budget: ${currency(project.budget, b.currency)}`);
  }
  if (revenue > 0) {
    lines.push(`Collected revenue: ${currency(revenue, b.currency)}`);
  } else {
    lines.push('No paid invoices recorded for this project yet.');
  }
  if (project.hourly_rate !== null) {
    lines.push(`Hourly rate: ${currency(project.hourly_rate, b.currency)}/h`);
  }
  if (project.budget !== null && revenue > 0) {
    const remaining = project.budget - revenue;
    lines.push(remaining >= 0 ? `Remaining budget: ${currency(remaining, b.currency)}` : `Over budget by ${currency(Math.abs(remaining), b.currency)}`);
  }

  return {
    intent: 'project_profitability',
    mode: 'engine',
    answer: `${project.name}: ${lines.join(' · ')}`,
    sources: ['invoices', 'projects', 'expenses'],
    items: [],
  };
}

function answerKnowledge(b: AiContextBundle, question: string): AiEngineAnswer {
  const query = question
    .toLowerCase()
    .replace(/knowledge|articles?|remember|look\s+up|saved\s+notes|do\s+i\s+have\s+anything\s+(about|on)?/g, '')
    .trim();

  const terms = query
    .split(/\s+/)
    .filter((t) => t.length > 2)
    .slice(0, 4);

  const matches = b.knowledge
    .map((a) => {
      const haystack = `${a.title} ${a.category} ${a.tags.join(' ')} ${a.content ?? ''}`.toLowerCase();
      const score = terms.reduce((s, t) => s + (haystack.includes(t) ? 1 : 0), 0);
      return { article: a, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, 5);

  const items: AiListItem[] = matches.map((m) => ({
    id: `knowledge-${m.article.id}`,
    kind: 'event',
    title: m.article.title,
    reason: `${m.article.category}${m.article.tags.length ? ` · ${m.article.tags.join(', ')}` : ''}`,
    action: null,
    severity: 'info',
  }));

  return {
    intent: 'knowledge',
    mode: 'engine',
    answer:
      matches.length === 0
        ? `I couldn't find a knowledge article matching "${query || question}". Try different keywords, or add an article to your Knowledge Hub.`
        : `From your Knowledge Hub:\n${matches.map((m) => `- ${m.article.title} (${m.article.category})`).join('\n')}`,
    sources: ['knowledge_base'],
    items,
  };
}

function answerOverview(b: AiContextBundle): AiEngineAnswer {
  const f = b.finance;
  const checks = runAutomationChecks({
    today_key: b.today_key,
    tasks: b.tasks,
    projects: b.projects,
    invoices: b.invoices,
  });

  return {
    intent: 'overview',
    mode: 'engine',
    answer: [
      `Business overview (${monthLabel(b.today_key)}):`,
      `- Revenue this month: ${currency(f.revenueThisMonth, b.currency)} (${currency(f.revenueAllTime, b.currency)} all time)`,
      `- Outstanding: ${currency(f.outstandingTotal, b.currency)} · Overdue: ${currency(f.overdueTotal, b.currency)}`,
      `- Active projects: ${b.projects.filter((p) => !['completed', 'cancelled'].includes(p.status)).length}`,
      `- Hours this week: ${hoursLabel(b.time_this_week_minutes)}`,
      `- ${checks.summary}`,
    ].join('\n'),
    sources: ['invoices', 'expenses', 'projects', 'tasks', 'time_entries'],
    items: [
      ...checks.overdue_invoices,
      ...checks.overdue_tasks,
      ...checks.at_risk_projects,
    ].slice(0, 5),
  };
}

function answerHelp(): AiEngineAnswer {
  return {
    intent: 'help',
    mode: 'engine',
    answer: `I can answer questions from your CRM data, for example:\n- "How much did I earn this month?"\n- "Which clients owe me money?"\n- "What projects are behind schedule?"\n- "How many hours did I track this week?"\n- "What tasks are overdue?"\n- "Which invoices are overdue?"\n- "What should I work on today?"\n- "How profitable is Project X?"\n- "Overview of my business"`,
    sources: [],
    items: [],
  };
}

// ------------------------------------------------------------
// ENTRY POINT
// ------------------------------------------------------------

export function answerFromBundle(question: string, bundle: AiContextBundle): AiEngineAnswer {
  const { intent, project_name } = classifyQuestion(question, bundle);

  switch (intent) {
    case 'earnings_month':
      return answerEarningsMonth(bundle);
    case 'earnings_overview':
      return answerEarningsOverview(bundle);
    case 'clients_owe':
      return answerClientsOwe(bundle);
    case 'projects_behind':
      return answerProjectsBehind(bundle);
    case 'hours_week':
      return answerHoursWeek(bundle);
    case 'project_time':
      return answerProjectTime(bundle);
    case 'tasks_overdue':
      return answerTasksOverdue(bundle);
    case 'work_today':
      return answerWorkToday(bundle);
    case 'invoices_overdue':
      return answerInvoicesOverdue(bundle);
    case 'project_profitability':
      return answerProjectProfitability(bundle, project_name);
    case 'knowledge':
      return answerKnowledge(bundle, question);
    case 'overview':
      return answerOverview(bundle);
    case 'help':
    default:
      return answerHelp();
  }
}
