'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  CheckSquare,
  Calendar,
  Clock,
  DollarSign,
  BookOpen,
  BarChart3,
  Settings,
  Sparkles,
  Plus,
  Timer,
  FileText,
  ReceiptText,
  FilePlus2,
  Megaphone,
  Upload,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useUIStore } from '@/stores/ui-store';
import { useAssistantStore } from '@/stores/assistant-store';
import { useClients } from '@/hooks/use-clients';
import { useProjects } from '@/hooks/use-projects';
import { useTasks } from '@/hooks/use-tasks';
import { useInvoices } from '@/hooks/use-finance';
import { useKnowledgeArticles } from '@/hooks/use-knowledge';
import { useClientStore } from '@/stores/client-store';
import { useProjectStore } from '@/stores/project-store';
import { useTaskStore } from '@/stores/task-store';
import { useFinanceStore } from '@/stores/finance-store';
import { useKnowledgeStore } from '@/stores/knowledge-store';
import { useOutreachStore } from '@/stores/outreach-store';
import { formatCurrency } from '@/lib/format';

const navigationItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Outreach', href: '/outreach', icon: Megaphone },
  { name: 'Clients', href: '/clients', icon: Users },
  { name: 'Projects', href: '/projects', icon: FolderKanban },
  { name: 'Tasks', href: '/tasks', icon: CheckSquare },
  { name: 'Calendar', href: '/calendar', icon: Calendar },
  { name: 'Time Tracker', href: '/time-tracker', icon: Clock },
  { name: 'Finance', href: '/finance', icon: DollarSign },
  { name: 'Knowledge Hub', href: '/knowledge', icon: BookOpen },
  { name: 'Analytics', href: '/analytics', icon: BarChart3 },
  { name: 'Settings', href: '/settings', icon: Settings },
];

type Navigate = (href: string, after?: () => void) => void;

const quickActions: Array<{
  name: string;
  href: string;
  icon: typeof Plus;
  run: () => void;
  keywords: string;
}> = [
  {
    name: 'New client',
    href: '/clients',
    icon: Users,
    keywords: 'create add contact company',
    run: () => useClientStore.getState().openForm(),
  },
  {
    name: 'New project',
    href: '/projects',
    icon: FolderKanban,
    keywords: 'create add engagement',
    run: () => useProjectStore.getState().openForm(),
  },
  {
    name: 'New task',
    href: '/tasks',
    icon: CheckSquare,
    keywords: 'create add todo',
    run: () => useTaskStore.getState().openForm(),
  },
  {
    name: 'New invoice',
    href: '/finance',
    icon: ReceiptText,
    keywords: 'create add bill charge',
    run: () => useFinanceStore.getState().openInvoiceForm(),
  },
  {
    name: 'New article',
    href: '/knowledge',
    icon: FilePlus2,
    keywords: 'create add note docs knowledge',
    run: () => useKnowledgeStore.getState().openForm(),
  },
  {
    name: 'Log time',
    href: '/time-tracker',
    icon: Timer,
    keywords: 'start timer track hours',
    run: () => undefined,
  },
  {
    name: 'Import leads CSV',
    href: '/outreach',
    icon: Upload,
    keywords: 'outreach leads csv import prospects',
    run: () => useOutreachStore.getState().setImportOpen(true),
  },
  {
    name: 'New outreach campaign',
    href: '/outreach/campaigns',
    icon: Megaphone,
    keywords: 'outreach campaign sequence create',
    run: () => useOutreachStore.getState().setNewCampaignOpen(true),
  },
];

const matches = (query: string, ...fields: Array<string | null | undefined>) => {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return fields.some((field) => field?.toLowerCase().includes(q));
};

function ResultMeta({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-auto shrink-0 pl-3 text-[11px] text-muted-foreground">
      {children}
    </span>
  );
}

/** Live entity search — mounted only while the palette is open. */
function EntityResults({
  query,
  navigate,
}: {
  query: string;
  navigate: Navigate;
}) {
  const { data: clients = [] } = useClients();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const { data: invoices = [] } = useInvoices();
  const { data: articles = [] } = useKnowledgeArticles();

  if (!query.trim()) return null;

  const clientHits = clients
    .filter((client) => matches(query, client.name, client.company, client.email))
    .slice(0, 4);
  const projectHits = projects
    .filter((project) => matches(query, project.name, project.description))
    .slice(0, 4);
  const taskHits = tasks
    .filter((task) => matches(query, task.title, task.description))
    .slice(0, 4);
  const invoiceHits = invoices
    .filter((invoice) => matches(query, invoice.invoice_number, invoice.client?.name))
    .slice(0, 4);
  const articleHits = articles
    .filter((article) => matches(query, article.title, article.category))
    .slice(0, 4);

  const hasHits =
    clientHits.length +
      projectHits.length +
      taskHits.length +
      invoiceHits.length +
      articleHits.length >
    0;

  if (!hasHits) return null;

  return (
    <>
      {clientHits.length > 0 && (
        <>
          <CommandGroup heading="Clients">
            {clientHits.map((client) => (
              <CommandItem
                key={`client-${client.id}`}
                value={`client ${client.name} ${client.company ?? ''}`}
                onSelect={() =>
                  navigate('/clients', () =>
                    useClientStore.getState().setSelectedClient(client)
                  )
                }
              >
                <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="truncate">{client.name}</span>
                <ResultMeta>{client.company || 'Client'}</ResultMeta>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
        </>
      )}

      {projectHits.length > 0 && (
        <>
          <CommandGroup heading="Projects">
            {projectHits.map((project) => (
              <CommandItem
                key={`project-${project.id}`}
                value={`project ${project.name}`}
                onSelect={() =>
                  navigate('/projects', () =>
                    useProjectStore.getState().setSelectedProject(project)
                  )
                }
              >
                <FolderKanban className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="truncate">{project.name}</span>
                <ResultMeta>{project.status.replaceAll('_', ' ')}</ResultMeta>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
        </>
      )}

      {taskHits.length > 0 && (
        <>
          <CommandGroup heading="Tasks">
            {taskHits.map((task) => (
              <CommandItem
                key={`task-${task.id}`}
                value={`task ${task.title}`}
                onSelect={() =>
                  navigate('/tasks', () =>
                    useTaskStore.getState().setSelectedTask(task)
                  )
                }
              >
                <CheckSquare className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="truncate">{task.title}</span>
                <ResultMeta>{task.priority}</ResultMeta>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
        </>
      )}

      {invoiceHits.length > 0 && (
        <>
          <CommandGroup heading="Invoices">
            {invoiceHits.map((invoice) => (
              <CommandItem
                key={`invoice-${invoice.id}`}
                value={`invoice ${invoice.invoice_number} ${invoice.client?.name ?? ''}`}
                onSelect={() =>
                  navigate('/finance', () =>
                    useFinanceStore.getState().setSelectedInvoice(invoice)
                  )
                }
              >
                <FileText className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="num truncate">{invoice.invoice_number}</span>
                <ResultMeta>
                  <span className="num">{formatCurrency(invoice.total)}</span>
                </ResultMeta>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
        </>
      )}

      {articleHits.length > 0 && (
        <>
          <CommandGroup heading="Knowledge">
            {articleHits.map((article) => (
              <CommandItem
                key={`article-${article.id}`}
                value={`article ${article.title} ${article.category}`}
                onSelect={() =>
                  navigate('/knowledge', () =>
                    useKnowledgeStore.getState().setSelectedArticle(article)
                  )
                }
              >
                <BookOpen className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="truncate">{article.title}</span>
                <ResultMeta>{article.category}</ResultMeta>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
        </>
      )}
    </>
  );
}

export function CommandPalette() {
  const { commandPaletteOpen, closeCommandPalette } = useUIStore();
  const openAssistant = useAssistantStore((s) => s.openAssistant);
  const router = useRouter();
  const [query, setQuery] = useState('');

  // ⌘K / Ctrl+K toggles the palette.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (useUIStore.getState().commandPaletteOpen) closeCommandPalette();
        else useUIStore.getState().openCommandPalette();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeCommandPalette]);

  const navigate: Navigate = (href, after) => {
    closeCommandPalette();
    setQuery('');
    router.push(href);
    // Store state persists across the route change, so the target page picks
    // the open drawer / form up as soon as it mounts.
    after?.();
  };

  return (
    <CommandDialog
      open={commandPaletteOpen}
      onOpenChange={(o) => {
        if (!o) {
          closeCommandPalette();
          setQuery('');
        }
      }}
    >
      <CommandInput
        placeholder="Search clients, projects, invoices, or run a command…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        {commandPaletteOpen && <EntityResults query={query} navigate={navigate} />}

        <CommandGroup heading="Actions">
          {quickActions.map((item) => (
            <CommandItem
              key={item.name}
              value={`${item.name} ${item.keywords}`}
              onSelect={() => navigate(item.href, item.run)}
            >
              <item.icon className="mr-2 h-4 w-4 text-muted-foreground" />
              {item.name}
              <span className="ml-auto text-[11px] text-muted-foreground/70">
                {item.href}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Ask AI">
          <CommandItem
            value="assistant ai ask business insights"
            onSelect={() => {
              closeCommandPalette();
              setQuery('');
              openAssistant({ contextLabel: 'Command palette', seedQuestion: undefined });
            }}
          >
            <Sparkles className="mr-2 h-4 w-4 text-primary" />
            Ask the AI assistant about your business
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navigate">
          {navigationItems.map((item) => (
            <CommandItem
              key={item.href}
              value={`go ${item.name} ${item.href}`}
              onSelect={() => navigate(item.href)}
            >
              <item.icon className="mr-2 h-4 w-4 text-muted-foreground" />
              {item.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
