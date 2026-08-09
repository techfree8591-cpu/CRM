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
import { ClientOverviewTab } from './client-overview-tab';
import { ClientActivityTab } from './client-activity-tab';
import { ClientNotesTab } from './client-notes-tab';
import { ClientContractsTab } from './client-contracts-tab';
import { ClientDocumentsTab } from './client-documents-tab';
import type { Client } from '@/types/database';

const statusConfig = {
  active: { label: 'Active', variant: 'default' as const },
  inactive: { label: 'Inactive', variant: 'secondary' as const },
  archived: { label: 'Archived', variant: 'outline' as const },
};

interface ClientDetailSheetProps {
  client: Client | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (client: Client) => void;
}

export function ClientDetailSheet({
  client,
  open,
  onOpenChange,
  onEdit,
}: ClientDetailSheetProps) {
  if (!client) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <div
              className="h-12 w-12 shrink-0 rounded-full"
              style={{ backgroundColor: client.color }}
            />
            <div className="min-w-0">
              <SheetTitle className="truncate">{client.name}</SheetTitle>
              {client.company && (
                <SheetDescription className="truncate">
                  {client.company}
                </SheetDescription>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={statusConfig[client.status].variant}>
              {statusConfig[client.status].label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Client since {format(new Date(client.created_at), 'MMM yyyy')}
            </span>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <Tabs defaultValue="overview">
            <TabsList className="w-full">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="notes">Notes</TabsTrigger>
              <TabsTrigger value="contracts">Contracts</TabsTrigger>
              <TabsTrigger value="documents">Docs</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="pt-4">
              <ClientOverviewTab client={client} />
            </TabsContent>
            <TabsContent value="activity" className="pt-4">
              <ClientActivityTab clientId={client.id} />
            </TabsContent>
            <TabsContent value="notes" className="pt-4">
              <ClientNotesTab clientId={client.id} />
            </TabsContent>
            <TabsContent value="contracts" className="pt-4">
              <ClientContractsTab clientId={client.id} />
            </TabsContent>
            <TabsContent value="documents" className="pt-4">
              <ClientDocumentsTab clientId={client.id} />
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter>
          <Button variant="outline" onClick={() => onEdit(client)}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
          <SheetClose render={<Button />}>Close</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
