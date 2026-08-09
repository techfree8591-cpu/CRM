'use client';

import { AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/stores/project-store';
import { useDeleteProject } from '@/hooks/use-projects';

export function DeleteProjectDialog() {
  const { isDeleteOpen, selectedProject, closeDelete } = useProjectStore();
  const deleteProjectMutation = useDeleteProject();

  const handleDelete = async () => {
    if (!selectedProject) return;
    await deleteProjectMutation.mutateAsync(selectedProject.id);
    closeDelete();
  };

  return (
    <Dialog open={isDeleteOpen} onOpenChange={(open) => !open && closeDelete()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 mx-auto sm:mx-0">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle className="text-center sm:text-left">
            Delete Project
          </DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">
              {selectedProject?.name}
            </span>
            ? This action cannot be undone. All associated tasks and time entries
            will also be deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete}>
            Delete Project
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
