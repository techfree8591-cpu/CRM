'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { GitBranch, Plus, Loader2, Link2, Unlink, AlertCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { projectDependencySchema, type ProjectDependencyFormData } from '@/validations/project';
import {
  useProjectDependencies,
  useCreateProjectDependency,
  useDeleteProjectDependency,
} from '@/hooks/use-project-detail';
import { useProjects } from '@/hooks/use-projects';
import { projectStatusConfig } from './project-status-config';

export function ProjectDependenciesTab({ projectId }: { projectId: string }) {
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useProjectDependencies(projectId);
  const createDependency = useCreateProjectDependency(projectId);
  const deleteDependency = useDeleteProjectDependency(projectId);
  const { data: allProjects = [] } = useProjects();

  const {
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProjectDependencyFormData>({
    resolver: zodResolver(projectDependencySchema),
    defaultValues: { depends_on_project_id: '' },
  });

  const selectedId = watch('depends_on_project_id');

  const dependsOn = useMemo(() => data?.dependsOn ?? [], [data]);
  const blockedBy = useMemo(() => data?.blockedBy ?? [], [data]);

  const projectName = (id: string) => allProjects.find((p) => p.id === id)?.name ?? 'Unknown project';
  const projectStatus = (id: string) => allProjects.find((p) => p.id === id)?.status;

  const availableProjects = useMemo(
    () =>
      allProjects.filter(
        (p) =>
          p.id !== projectId &&
          !dependsOn.some((d) => d.depends_on_project_id === p.id) &&
          !blockedBy.some((b) => b.project_id === p.id)
      ),
    [allProjects, projectId, dependsOn, blockedBy]
  );

  const onSubmit = async (data: ProjectDependencyFormData) => {
    setActionError(null);
    try {
      await createDependency.mutateAsync(data);
      reset({ depends_on_project_id: '' });
      setShowForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add dependency');
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setActionError(null);
    try {
      const dep = dependsOn.find((d) => d.id === id);
      if (dep) await deleteDependency.mutateAsync(dep);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove dependency');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {!showForm && (
        <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Dependency
        </Button>
      )}

      {showForm && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Link2 className="h-4 w-4 text-muted-foreground" />
              This project depends on
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setShowForm(false);
                reset({ depends_on_project_id: '' });
              }}
              aria-label="Cancel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <Select
            value={selectedId}
            onValueChange={(v: string | null) => {
              if (v) setValue('depends_on_project_id', v);
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a project" />
            </SelectTrigger>
            <SelectContent>
              {availableProjects.length === 0 ? (
                <div className="px-2 py-1.5 text-sm text-muted-foreground">No other projects available</div>
              ) : (
                availableProjects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          {errors.depends_on_project_id && (
            <p className="text-xs text-destructive">{errors.depends_on_project_id.message}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false);
                reset({ depends_on_project_id: '' });
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createDependency.isPending || availableProjects.length === 0}>
              {createDependency.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add
            </Button>
          </div>
        </form>
      )}

      {actionError && (
        <div role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[56px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load dependencies"
          message={error?.message || 'Could not load project dependencies.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : dependsOn.length === 0 && blockedBy.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No dependencies"
          description="Link projects that must finish before this one can start."
          className="py-8"
        />
      ) : (
        <div className="space-y-5">
          {dependsOn.length > 0 && (
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Link2 className="h-3.5 w-3.5" />
                Depends on
              </h4>
              <div className="space-y-2">
                {dependsOn.map((dep) => {
                  const status = projectStatus(dep.depends_on_project_id);
                  return (
                    <div
                      key={dep.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {projectName(dep.depends_on_project_id)}
                        </span>
                        {status && (
                          <Badge variant={projectStatusConfig[status].variant} className="shrink-0">
                            {projectStatusConfig[status].label}
                          </Badge>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0"
                        disabled={busyId === dep.id}
                        onClick={() => handleDelete(dep.id)}
                        title="Remove dependency"
                      >
                        {busyId === dep.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                        ) : (
                          <Unlink className="h-4 w-4 text-destructive" />
                        )}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {blockedBy.length > 0 && (
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <GitBranch className="h-3.5 w-3.5" />
                Blocked by this project
              </h4>
              <div className="space-y-2">
                {blockedBy.map((dep) => {
                  const status = projectStatus(dep.project_id);
                  return (
                    <div
                      key={dep.id}
                      className="flex items-center gap-2 rounded-lg border border-dashed p-3"
                    >
                      <span className="truncate text-sm font-medium">{projectName(dep.project_id)}</span>
                      {status && (
                        <Badge variant={projectStatusConfig[status].variant} className="shrink-0">
                          {projectStatusConfig[status].label}
                        </Badge>
                      )}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        waits on this
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
