'use client';

import { Pencil } from 'lucide-react';
import { format } from 'date-fns';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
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

  if (!project) return null;

  // Prefer the freshly-fetched detail row so the header badges always reflect
  // the latest status/priority (e.g. after a milestone auto-completes the project).
  const fresh = detail ?? project;
  const statusConfig = projectStatusConfig[fresh.status];
  const StatusIcon = statusConfig.icon;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl">
        <SheetHeader>
          <div className="min-w-0">
            <SheetTitle className="truncate">{fresh.name}</SheetTitle>
            <SheetDescription className="truncate">
              {detail?.client?.name ?? 'No client'}
              {detail?.client?.company ? ` · ${detail.client.company}` : ''}
            </SheetDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusConfig.variant}>
              <StatusIcon className={`mr-1 h-3 w-3 ${statusConfig.color}`} />
              {statusConfig.label}
            </Badge>
            <Badge variant={projectPriorityConfig[fresh.priority].variant}>
              {projectPriorityConfig[fresh.priority].label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Created {format(new Date(project.created_at), 'MMM d, yyyy')}
            </span>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <Tabs defaultValue="overview">
            <TabsList className="w-full max-w-full overflow-x-auto">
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
            <TabsContent value="overview" className="pt-4">
              <ProjectOverviewTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="milestones" className="pt-4">
              <ProjectMilestonesTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="documents" className="pt-4">
              <ProjectDocumentsTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="comments" className="pt-4">
              <ProjectCommentsTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="dependencies" className="pt-4">
              <ProjectDependenciesTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="activity" className="pt-4">
              <ProjectActivityTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="invoices" className="pt-4">
              <ProjectInvoicesTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="time" className="pt-4">
              <ProjectTimeEntriesTab projectId={project.id} />
            </TabsContent>
            <TabsContent value="insights" className="pt-4">
              <ProjectInsightsTab projectId={project.id} />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onEdit(project)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
