'use client';

import { useRef, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Pencil,
  Trash2,
  Calendar,
  Filter,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  List,
  Columns3,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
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
import { TaskFormDialog } from '@/components/tasks/task-form-dialog';
import { DeleteTaskDialog } from '@/components/tasks/delete-task-dialog';
import { TaskDetailSheet } from '@/components/tasks/task-detail-sheet';
import { taskStatusConfig, taskPriorityConfig } from '@/components/tasks/task-status-config';
import { useTaskStore } from '@/stores/task-store';
import { useTasks, useUpdateTaskStatus } from '@/hooks/use-tasks';
import { useProjects } from '@/hooks/use-projects';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/database';

const ITEMS_PER_PAGE = 8;

const KANBAN_COLUMNS: Array<{ status: Task['status']; label: string }> = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'review', label: 'Review' },
  { status: 'done', label: 'Done' },
];

export default function TasksPage() {
  const {
    searchParams,
    setSearchParams,
    setView,
    view,
    openForm,
    openDelete,
    getFilteredTasks,
  } = useTaskStore();

  const { data: tasks = [], isLoading, error } = useTasks();
  const { data: projects = [] } = useProjects();
  const updateStatus = useUpdateTaskStatus();

  const [page, setPage] = useState(1);
  const [detailTask, setDetailTask] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  // Suppresses the synthetic click that fires after a drag ends on the same card.
  const didDrag = useRef(false);

  const filteredTasks = getFilteredTasks(tasks);
  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / ITEMS_PER_PAGE));
  const paginatedTasks = filteredTasks.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  const selectedDetail = tasks.find((t) => t.id === detailTask) ?? null;
  const getProjectName = (projectId: string | null) =>
    projects.find((p) => p.id === projectId)?.name || 'No project';

  // Kanban grouping (cancelled tasks stay visible only in list view)
  const kanbanGroups = new Map<Task['status'], Task[]>();
  for (const col of KANBAN_COLUMNS) kanbanGroups.set(col.status, []);
  for (const task of filteredTasks) {
    if (task.status === 'cancelled') continue;
    const list = kanbanGroups.get(task.status);
    if (list) list.push(task);
  }

  const statusCounts = {
    all: tasks.length,
    todo: tasks.filter((t) => t.status === 'todo').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    review: tasks.filter((t) => t.status === 'review').length,
    done: tasks.filter((t) => t.status === 'done').length,
    cancelled: tasks.filter((t) => t.status === 'cancelled').length,
  };

  const handleStatusUpdate = async (id: string, status: Task['status']) => {
    try {
      await updateStatus.mutateAsync({ id, status });
    } catch (error) {
      console.error('Error updating task status:', error);
    }
  };

  const handleDrop = (e: React.DragEvent, status: Task['status']) => {
    e.preventDefault();
    setDraggingId(null);
    setDragOverColumn(null);
    const id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    const task = tasks.find((t) => t.id === id);
    if (!task || task.status === status) return;
    void handleStatusUpdate(id, status);
  };

  const openDetail = (taskId: string) => {
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    setDetailTask(taskId);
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
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[140px]" />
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
          title="Failed to load tasks"
          message={error.message || 'Something went wrong while fetching tasks.'}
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
          title="Tasks"
          description="Manage your to-do list, track progress, and never miss a deadline."
          actions={
            <div className="flex items-center gap-2">
              {/* View toggle */}
              <div className="flex items-center rounded-lg border p-0.5">
                <Button
                  variant={view === 'list' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-8 px-3"
                  onClick={() => setView('list')}
                >
                  <List className="mr-1.5 h-4 w-4" />
                  List
                </Button>
                <Button
                  variant={view === 'kanban' ? 'default' : 'ghost'}
                  size="sm"
                  className="h-8 px-3"
                  onClick={() => setView('kanban')}
                >
                  <Columns3 className="mr-1.5 h-4 w-4" />
                  Board
                </Button>
              </div>
              <Button onClick={() => openForm()}>
                <Plus className="mr-2 h-4 w-4" />
                New Task
              </Button>
            </div>
          }
        />

        {/* Status Tabs */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(statusCounts).map(([status, count]) => (
            <Button
              key={status}
              variant={searchParams.status === status ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSearchParams({ status: status as typeof searchParams.status });
                setPage(1);
              }}
            >
              {status === 'all'
                ? 'All'
                : taskStatusConfig[status as keyof typeof taskStatusConfig].label}
              <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-xs">
                {count}
              </Badge>
            </Button>
          ))}
        </div>

        {/* Search & Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search tasks by title, description, or label..."
                  className="pl-9"
                  value={searchParams.query || ''}
                  onChange={(e) => {
                    setSearchParams({ query: e.target.value });
                    setPage(1);
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <Select
                  value={searchParams.project_id || 'all'}
                  onValueChange={(v: string | null) => {
                    setSearchParams({ project_id: v === 'all' ? undefined : (v || undefined) });
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    <SelectItem value="">No project</SelectItem>
                    {projects.map((project) => (
                      <SelectItem key={project.id} value={project.id}>
                        {project.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                    <SelectItem value="title-asc">Title A-Z</SelectItem>
                    <SelectItem value="due_date-asc">Due date</SelectItem>
                    <SelectItem value="priority-asc">Priority</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ===== KANBAN VIEW ===== */}
        {view === 'kanban' ? (
          filteredTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks found"
              description="Try adjusting your search or filters, or create your first task."
              action={{ label: 'Create Task', onClick: () => openForm() }}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {KANBAN_COLUMNS.map((col) => {
                const colTasks = kanbanGroups.get(col.status) ?? [];
                const isOver = draggingId !== null && dragOverColumn === col.status;
                return (
                  <div
                    key={col.status}
                    onDragOver={(e) => e.preventDefault()}
                    onDragEnter={() => setDragOverColumn(col.status)}
                    onDragLeave={(e) => {
                      // Only clear when leaving the column itself (not its children)
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverColumn(null);
                      }
                    }}
                    onDrop={(e) => handleDrop(e, col.status)}
                    className={cn(
                      'flex flex-col rounded-xl border bg-muted/30 p-3 transition-colors',
                      isOver && 'border-primary/40 bg-primary/5'
                    )}
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <span className="text-sm font-semibold">{col.label}</span>
                      <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                        {colTasks.length}
                      </Badge>
                    </div>
                    <div className="flex min-h-[120px] flex-1 flex-col gap-2">
                      {colTasks.length === 0 ? (
                        <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                          Drop tasks here
                        </p>
                      ) : (
                        colTasks.map((task) => (
                          <Card
                            key={task.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggingId(task.id);
                              didDrag.current = true;
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggingId(null);
                              setDragOverColumn(null);
                              // Reset after the synthetic click has had a chance to fire.
                              setTimeout(() => {
                                didDrag.current = false;
                              }, 0);
                            }}
                            onClick={() => openDetail(task.id)}
                            className={cn(
                              'cursor-grab transition-all hover:shadow-md active:cursor-grabbing',
                              draggingId === task.id && 'opacity-50'
                            )}
                          >
                            <CardContent className="p-3">
                              <p className="truncate text-sm font-medium">{task.title}</p>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <Badge variant={taskPriorityConfig[task.priority].variant}>
                                  <span className={`mr-1 h-1.5 w-1.5 rounded-full ${taskPriorityConfig[task.priority].color}`} />
                                  {taskPriorityConfig[task.priority].label}
                                </Badge>
                                {task.due_date && (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Calendar className="h-3 w-3" />
                                    {format(new Date(task.due_date), 'MMM d')}
                                  </span>
                                )}
                              </div>
                              {task.labels.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1">
                                  {task.labels.slice(0, 2).map((label) => (
                                    <span key={label} className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                      {label}
                                    </span>
                                  ))}
                                  {task.labels.length > 2 && (
                                    <span className="text-[10px] text-muted-foreground">
                                      +{task.labels.length - 2}
                                    </span>
                                  )}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : /* ===== LIST VIEW ===== */
        paginatedTasks.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title="No tasks found"
            description={
              searchParams.query ||
              searchParams.status !== 'all' ||
              searchParams.priority !== 'all' ||
              searchParams.project_id
                ? 'Try adjusting your search or filters.'
                : 'Get started by creating your first task.'
            }
            action={
              !searchParams.query &&
              searchParams.status === 'all' &&
              searchParams.priority === 'all' &&
              !searchParams.project_id
                ? { label: 'Create Task', onClick: () => openForm() }
                : undefined
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {paginatedTasks.map((task) => {
              const StatusIcon = taskStatusConfig[task.status].icon;
              return (
                <Card
                  key={task.id}
                  className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20"
                  onClick={() => setDetailTask(task.id)}
                >
                  <CardContent className="p-4">
                    <div className="space-y-2.5">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              task.status === 'done'
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-input'
                            }`}
                          >
                            {task.status === 'done' && (
                              <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none">
                                <path
                                  d="M2.5 6.5l2.5 2.5 4.5-5"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </span>
                          <div className="min-w-0">
                            <h3
                              className={cn(
                                'truncate font-semibold',
                                task.status === 'done' && 'line-through text-muted-foreground'
                              )}
                            >
                              {task.title}
                            </h3>
                            <p className="truncate text-sm text-muted-foreground">
                              {getProjectName(task.project_id)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openForm(task);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDelete(task);
                            }}
                          >
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      </div>

                      {/* Status & Priority */}
                      <div className="flex items-center gap-2">
                        <Badge variant={taskStatusConfig[task.status].variant}>
                          <StatusIcon className={`mr-1 h-3 w-3 ${taskStatusConfig[task.status].color}`} />
                          {taskStatusConfig[task.status].label}
                        </Badge>
                        <Badge variant={taskPriorityConfig[task.priority].variant}>
                          <span className={`mr-1 h-2 w-2 rounded-full ${taskPriorityConfig[task.priority].color}`} />
                          {taskPriorityConfig[task.priority].label}
                        </Badge>
                      </div>

                      {/* Meta */}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {task.due_date && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {format(new Date(task.due_date), 'MMM d, yyyy')}
                          </span>
                        )}
                        {task.labels.slice(0, 3).map((label) => (
                          <span key={label} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                            {label}
                          </span>
                        ))}
                      </div>

                      {/* Quick Status Actions */}
                      {task.status === 'todo' && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusUpdate(task.id, 'in_progress');
                          }}
                        >
                          <Loader2 className="mr-1 h-3 w-3" />
                          Start
                        </Button>
                      )}
                      {task.status === 'in_progress' && (
                        <div className="flex gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusUpdate(task.id, 'review');
                            }}
                          >
                            Review
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStatusUpdate(task.id, 'done');
                            }}
                          >
                            Done
                          </Button>
                        </div>
                      )}
                      {task.status === 'review' && (
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusUpdate(task.id, 'done');
                          }}
                        >
                          Approve
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Pagination (list view only) */}
        {view === 'list' && totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(page - 1) * ITEMS_PER_PAGE + 1} to{' '}
              {Math.min(page * ITEMS_PER_PAGE, filteredTasks.length)} of{' '}
              {filteredTasks.length} tasks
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

      {/* Task Detail Sheet */}
      <TaskDetailSheet
        task={selectedDetail}
        open={!!detailTask}
        onOpenChange={(open) => !open && setDetailTask(null)}
        onEdit={(task) => {
          setDetailTask(null);
          openForm(task);
        }}
      />

      {/* Form & Delete Dialogs */}
      <TaskFormDialog />
      <DeleteTaskDialog />
    </DashboardLayout>
  );
}
