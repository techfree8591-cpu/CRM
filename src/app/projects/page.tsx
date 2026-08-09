'use client';

import { useState } from 'react';
import {
  FolderKanban,
  Plus,
  Search,
  Pencil,
  Trash2,
  Calendar,
  DollarSign,
  Filter,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  XCircle,
  Eye,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ProjectFormDialog } from '@/components/projects/project-form-dialog';
import { DeleteProjectDialog } from '@/components/projects/delete-project-dialog';
import { ProjectDetailSheet } from '@/components/projects/project-detail-sheet';
import { useProjectStore } from '@/stores/project-store';
import { useProjects, useUpdateProjectStatus } from '@/hooks/use-projects';
import { useClients } from '@/hooks/use-clients';
import { format } from 'date-fns';

const ITEMS_PER_PAGE = 6;

const statusConfig = {
  not_started: { label: 'Not Started', variant: 'secondary' as const, icon: Circle, color: 'text-muted-foreground' },
  planning: { label: 'Planning', variant: 'outline' as const, icon: Eye, color: 'text-blue-500' },
  in_progress: { label: 'In Progress', variant: 'default' as const, icon: Loader2, color: 'text-primary' },
  review: { label: 'Review', variant: 'secondary' as const, icon: Eye, color: 'text-yellow-500' },
  completed: { label: 'Completed', variant: 'default' as const, icon: CheckCircle2, color: 'text-emerald-500' },
  cancelled: { label: 'Cancelled', variant: 'outline' as const, icon: XCircle, color: 'text-red-500' },
};

const priorityConfig = {
  low: { label: 'Low', variant: 'secondary' as const, color: 'bg-blue-500' },
  medium: { label: 'Medium', variant: 'outline' as const, color: 'bg-yellow-500' },
  high: { label: 'High', variant: 'default' as const, color: 'bg-orange-500' },
  urgent: { label: 'Urgent', variant: 'destructive' as const, color: 'bg-red-500' },
};

export default function ProjectsPage() {
  const {
    searchParams,
    setSearchParams,
    openForm,
    openDelete,
    getFilteredProjects,
  } = useProjectStore();

  // Fetch projects and clients from Supabase
  const { data: projects = [], isLoading, error } = useProjects();
  const { data: clients = [] } = useClients();
  const updateStatus = useUpdateProjectStatus();

  const [page, setPage] = useState(1);
  const [detailProject, setDetailProject] = useState<string | null>(null);

  const filteredProjects = getFilteredProjects(projects);
  const totalPages = Math.ceil(filteredProjects.length / ITEMS_PER_PAGE);
  const paginatedProjects = filteredProjects.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  const selectedDetail = projects.find((p) => p.id === detailProject);
  const getClientName = (clientId: string | null) =>
    clients.find((c) => c.id === clientId)?.name || 'No Client';

  const statusCounts = {
    all: projects.length,
    not_started: projects.filter((p) => p.status === 'not_started').length,
    planning: projects.filter((p) => p.status === 'planning').length,
    in_progress: projects.filter((p) => p.status === 'in_progress').length,
    review: projects.filter((p) => p.status === 'review').length,
    completed: projects.filter((p) => p.status === 'completed').length,
    cancelled: projects.filter((p) => p.status === 'cancelled').length,
  };

  const handleStatusUpdate = async (id: string, status: 'not_started' | 'planning' | 'in_progress' | 'review' | 'completed' | 'cancelled') => {
    try {
      await updateStatus.mutateAsync({ id, status });
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-[150px]" />
              <Skeleton className="h-4 w-[250px]" />
            </div>
            <Skeleton className="h-9 w-[120px]" />
          </div>
          <div className="flex gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-[100px]" />
            ))}
          </div>
          <Skeleton className="h-[60px] w-full" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[200px]" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // Error state
  if (error) {
    return (
      <DashboardLayout>
        <ErrorState
          title="Failed to load projects"
          message={error.message || 'Something went wrong while fetching projects.'}
          onRetry={() => window.location.reload()}
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <PageHeader
          title="Projects"
          description="Track your projects, milestones, and progress."
          actions={
            <Button onClick={() => openForm()}>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Button>
          }
        />

        {/* Status Tabs */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(statusCounts).map(([status, count]) => {
            const config = status !== 'all'
              ? statusConfig[status as keyof typeof statusConfig]
              : { label: 'All', color: '' };
            return (
              <Button
                key={status}
                variant={searchParams.status === status ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setSearchParams({ status: status as typeof searchParams.status });
                  setPage(1);
                }}
              >
                {config.label}
                <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-xs">
                  {count}
                </Badge>
              </Button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search projects by name or description..."
                  className="pl-9"
                  value={searchParams.query || ''}
                  onChange={(e) => {
                    setSearchParams({ query: e.target.value });
                    setPage(1);
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select
                  value={searchParams.priority}
                  onValueChange={(v: string | null) => {
                    if (v) {
                      setSearchParams({ priority: v as typeof searchParams.priority });
                      setPage(1);
                    }
                  }}
                >
                  <SelectTrigger className="w-[130px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priority</SelectItem>
                    <SelectItem value="urgent">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-red-500" />
                      Urgent
                    </SelectItem>
                    <SelectItem value="high">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-orange-500" />
                      High
                    </SelectItem>
                    <SelectItem value="medium">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-yellow-500" />
                      Medium
                    </SelectItem>
                    <SelectItem value="low">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-blue-500" />
                      Low
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={`${searchParams.sort}-${searchParams.order}`}
                  onValueChange={(v: string | null) => {
                    if (v) {
                      const [sort, order] = v.split('-') as [typeof searchParams.sort, typeof searchParams.order];
                      setSearchParams({ sort, order });
                    }
                  }}
                >
                  <SelectTrigger className="w-[150px]">
                    <ArrowUpDown className="mr-2 h-4 w-4" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="created_at-desc">Newest</SelectItem>
                    <SelectItem value="created_at-asc">Oldest</SelectItem>
                    <SelectItem value="name-asc">Name A-Z</SelectItem>
                    <SelectItem value="deadline-asc">Deadline</SelectItem>
                    <SelectItem value="progress-desc">Progress</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Project List */}
        {paginatedProjects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects found"
            description={
              searchParams.query || searchParams.status !== 'all'
                ? 'Try adjusting your search or filters.'
                : 'Get started by creating your first project.'
            }
            action={
              !searchParams.query && searchParams.status === 'all'
                ? { label: 'Create Project', onClick: () => openForm() }
                : undefined
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {paginatedProjects.map((project) => {
              const StatusIcon = statusConfig[project.status].icon;
              return (
                <Card
                  key={project.id}
                  className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20"
                  onClick={() => setDetailProject(project.id)}
                >
                  <CardContent className="p-5">
                    <div className="space-y-3">
                      {/* Header */}
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold truncate">{project.name}</h3>
                          <p className="text-sm text-muted-foreground truncate">
                            {getClientName(project.client_id)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openForm(project);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDelete(project);
                            }}
                          >
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      </div>

                      {/* Status & Priority */}
                      <div className="flex items-center gap-2">
                        <Badge variant={statusConfig[project.status].variant}>
                          <StatusIcon className={`mr-1 h-3 w-3 ${statusConfig[project.status].color}`} />
                          {statusConfig[project.status].label}
                        </Badge>
                        <Badge variant={priorityConfig[project.priority].variant}>
                          <span className={`mr-1 h-2 w-2 rounded-full ${priorityConfig[project.priority].color}`} />
                          {priorityConfig[project.priority].label}
                        </Badge>
                      </div>

                      {/* Progress */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Progress</span>
                          <span className="font-medium">{project.progress}%</span>
                        </div>
                        <Progress value={project.progress} className="h-2" />
                      </div>

                      {/* Meta */}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {project.deadline && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {format(new Date(project.deadline), 'MMM d, yyyy')}
                          </span>
                        )}
                        {project.budget && (
                          <span className="flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />
                            ${project.budget.toLocaleString()}
                          </span>
                        )}
                      </div>

                      {/* Quick Status Actions */}
                      {project.status !== 'completed' && project.status !== 'cancelled' && (
                        <div className="flex gap-1 pt-1">
                          {project.status === 'not_started' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStatusUpdate(project.id, 'in_progress');
                              }}
                            >
                              <Loader2 className="mr-1 h-3 w-3" />
                              Start
                            </Button>
                          )}
                          {project.status === 'in_progress' && (
                            <>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStatusUpdate(project.id, 'review');
                                }}
                              >
                                <Eye className="mr-1 h-3 w-3" />
                                Review
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStatusUpdate(project.id, 'completed');
                                }}
                              >
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                Complete
                              </Button>
                            </>
                          )}
                          {project.status === 'review' && (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStatusUpdate(project.id, 'completed');
                              }}
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Approve
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(page - 1) * ITEMS_PER_PAGE + 1} to{' '}
              {Math.min(page * ITEMS_PER_PAGE, filteredProjects.length)} of{' '}
              {filteredProjects.length} projects
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <Button
                  key={p}
                  variant={p === page ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setPage(p)}
                >
                  {p}
                </Button>
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Project Detail Sheet */}
      <ProjectDetailSheet
        project={selectedDetail ?? null}
        open={!!detailProject}
        onOpenChange={(open) => !open && setDetailProject(null)}
        onEdit={(project) => {
          setDetailProject(null);
          openForm(project);
        }}
      />

      {/* Form & Delete Dialogs */}
      <ProjectFormDialog />
      <DeleteProjectDialog />
    </DashboardLayout>
  );
}
