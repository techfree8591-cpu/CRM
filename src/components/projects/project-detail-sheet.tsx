'use client';

import { FilePlus2, Pencil, Plus, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  RecordSheet,
  RecordSheetBody,
  RecordSheetFooter,
  RecordSheetHeader,
  RecordSheetTabBar,
} from '@/components/ui/record-sheet';
import { ProjectOverviewTab } from './project-overview-tab';
import { ProjectMilestonesTab } from './project-milestones-tab';
import { ProjectDocumentsTab } from './project-documents-tab';
import { ProjectCommentsTab } from './project-comments-tab';
import { ProjectDependenciesTab } from './project-dependencies-tab';
import { ProjectActivityTab } from './project-activity-tab';
import { ProjectInvoicesTab } from './project-invoices-tab';
import { ProjectTimeEntriesTab } from './project-time-entries-tab';
import { ProjectInsightsTab } from '@/components/ai/project-insights-tab';
import { projectStatusConfig, projectPriorityConfig } from './project-status-config';
import { useProjectDetail } from '@/hooks/use-project-detail';
import { useTaskStore } from '@/stores/task-store';
import { useFinanceStore } from '@/stores/finance-store';
import type { Project } from '@/types/database';

interface ProjectDetailSheetProps {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (project: Project) => void;
}

export function ProjectDetailSheet({
  project,
  open,
  onOpenChange,
  onEdit,
}: ProjectDetailSheetProps) {
  const { data: detail } = useProjectDetail(open ? project?.id ?? null : null);
  const openTaskForm = useTaskStore((s) => s.openForm);
  const openInvoiceForm = useFinanceStore((s) => s.openInvoiceForm);

  if (!project) return null;

  // Prefer the freshly-fetched detail row so the header badges always reflect
  // the latest status/priority (e.g. after a milestone auto-completes the project).
  const fresh = detail ?? project;
  const statusConfig = projectStatusConfig[fresh.status];
  const StatusIcon = statusConfig.icon;

  const clientId = detail?.client?.id ?? project.client_id ?? undefined;

  return (
    <RecordSheet open={open} onOpenChange={onOpenChange}>
      <RecordSheetHeader
        title={fresh.name}
        description={
          detail?.client?.name
            ? `${detail.client.name}${detail.client.company ? ` · ${detail.client.company}` : ''}`
            : 'No client'
        }
        media={
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2">
            <StatusIcon className={`h-4 w-4 ${statusConfig.color}`} />
          </div>
        }
        meta={
          <>
            <Badge variant={statusConfig.variant}>{statusConfig.label}</Badge>
            <Badge variant={projectPriorityConfig[fresh.priority].variant}>
              {projectPriorityConfig[fresh.priority].label}
            </Badge>
            <span className="num text-[11px] text-muted-foreground">
              {fresh.progress}% complete
            </span>
            <span className="num text-[11px] text-muted-foreground">
              Created {format(new Date(project.created_at), 'MMM d, yyyy')}
            </span>
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2 text-xs"
            onClick={() => onEdit(project)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        }
      />

      <Tabs defaultValue="overview" className="min-h-0 flex-1 flex-col gap-0">
        <RecordSheetTabBar>
          <TabsList
            variant="line"
            className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0"
          >
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="milestones">Milestones</TabsTrigger>
            <TabsTrigger value="documents">Files</TabsTrigger>
            <TabsTrigger value="comments">Comments</TabsTrigger>
            <TabsTrigger value="dependencies">Deps</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="invoices">Invoices</TabsTrigger>
            <TabsTrigger value="time">Time</TabsTrigger>
            <TabsTrigger value="insights">AI Insights</TabsTrigger>
          </TabsList>
        </RecordSheetTabBar>

        <RecordSheetBody className="min-h-0">
          <TabsContent value="overview">
            <ProjectOverviewTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="milestones">
            <ProjectMilestonesTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="documents">
            <ProjectDocumentsTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="comments">
            <ProjectCommentsTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="dependencies">
            <ProjectDependenciesTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="activity">
            <ProjectActivityTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="invoices">
            <ProjectInvoicesTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="time">
            <ProjectTimeEntriesTab projectId={project.id} />
          </TabsContent>
          <TabsContent value="insights">
            <ProjectInsightsTab projectId={project.id} />
          </TabsContent>
        </RecordSheetBody>
      </Tabs>

      <RecordSheetFooter>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => openTaskForm(undefined, { project_id: project.id })}
          >
            <Plus className="h-3.5 w-3.5" />
            Task
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() =>
              openInvoiceForm(undefined, {
                client_id: clientId,
                project_id: project.id,
              })
            }
            disabled={!clientId}
            title={clientId ? undefined : 'Link a client first to invoice this project'}
          >
            <Receipt className="h-3.5 w-3.5" />
            Invoice
          </Button>
          <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
            <FilePlus2 className="h-3 w-3" />
            <kbd className="rounded border border-border px-1 font-mono text-[10px]">Esc</kbd>
            closes
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </RecordSheetFooter>
    </RecordSheet>
  );
}
