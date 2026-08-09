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
import { useTaskStore } from '@/stores/task-store';
import { useDeleteTask } from '@/hooks/use-tasks';

export function DeleteTaskDialog() {
  const { isDeleteOpen, selectedTask, closeDelete } = useTaskStore();
  const deleteTaskMutation = useDeleteTask();

  const handleDelete = async () => {
    if (!selectedTask) return;
    await deleteTaskMutation.mutateAsync(selectedTask);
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
            Delete Task
          </DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">
              {selectedTask?.title}
            </span>
            ? This action cannot be undone. All associated subtasks will also
            be deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete}>
            Delete Task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
