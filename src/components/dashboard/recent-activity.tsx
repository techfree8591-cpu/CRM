'use client';

import {
  Activity as ActivityIcon,
  CheckSquare,
  Clock,
  DollarSign,
  FolderKanban,
  FileText,
  BookOpen,
  ScrollText,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { RecentActivityItem } from '@/queries/dashboard';

interface RecentActivityProps {
  activities: RecentActivityItem[];
}

const entityConfig: Record<string, { icon: LucideIcon; className: string }> = {
  client: { icon: Users, className: 'bg-primary/10 text-primary' },
  project: { icon: FolderKanban, className: 'bg-blue-500/10 text-blue-500' },
  invoice: { icon: DollarSign, className: 'bg-emerald-500/10 text-emerald-500' },
  task: { icon: CheckSquare, className: 'bg-yellow-500/10 text-yellow-600' },
  time_entry: { icon: Clock, className: 'bg-violet-500/10 text-violet-500' },
  milestone: { icon: CheckSquare, className: 'bg-teal-500/10 text-teal-500' },
  note: { icon: FileText, className: 'bg-orange-500/10 text-orange-500' },
  contract: { icon: ScrollText, className: 'bg-rose-500/10 text-rose-500' },
  document: { icon: FileText, className: 'bg-slate-500/10 text-slate-500' },
  knowledge: { icon: BookOpen, className: 'bg-sky-500/10 text-sky-500' },
};

function formatAction(action: string): string {
  // "client.created" -> "Client created" (fallback for legacy dots), else capitalize
  const readable = action.replace(/\./g, ' ');
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

export function RecentActivity({ activities }: RecentActivityProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>Your latest business events</CardDescription>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <EmptyState
            icon={ActivityIcon}
            title="No activity yet"
            description="Actions you take across clients, projects, and invoices will appear here."
          />
        ) : (
          <div className="space-y-4">
            {activities.map((item) => {
              const config = entityConfig[item.entity_type] ?? {
                icon: ActivityIcon,
                className: 'bg-muted text-muted-foreground',
              };
              const Icon = config.icon;

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${config.className}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{formatAction(item.action)}</p>
                      {item.description && (
                        <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                      )}
                    </div>
                  </div>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
