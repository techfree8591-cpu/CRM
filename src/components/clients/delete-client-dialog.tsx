'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useClientStore } from '@/stores/client-store';
import { useDeleteClient } from '@/hooks/use-clients';

export function DeleteClientDialog() {
  const { isDeleteOpen, selectedClient, closeDelete } = useClientStore();
  const deleteClient = useDeleteClient();

  const handleDelete = async () => {
    if (!selectedClient) return;

    try {
      await deleteClient.mutateAsync(selectedClient.id);
      closeDelete();
    } catch {
      // Error surfaced inline below (paid-invoice lock, etc.)
    }
  };

  const deleteError = deleteClient.error ? String(deleteClient.error.message || deleteClient.error) : null;

  return (
    <Dialog open={isDeleteOpen} onOpenChange={(open) => !open && closeDelete()}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 mx-auto sm:mx-0">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle className="text-center sm:text-left">
            Delete Client
          </DialogTitle>
          <DialogDescription className="text-center sm:text-left">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">
              {selectedClient?.name}
            </span>
            ? This action cannot be undone. All associated projects, invoices,
            and notes will also be deleted.
          </DialogDescription>
        </DialogHeader>
        {deleteError && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {deleteError}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeDelete}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteClient.isPending}
          >
            {deleteClient.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Delete Client
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
