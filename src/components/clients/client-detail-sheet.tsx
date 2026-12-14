'use client';

import { FolderPlus, Mail, Pencil, Phone, Receipt } from 'lucide-react';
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
import { ClientOverviewTab } from './client-overview-tab';
import { ClientActivityTab } from './client-activity-tab';
import { ClientNotesTab } from './client-notes-tab';
import { ClientContractsTab } from './client-contracts-tab';
import { ClientDocumentsTab } from './client-documents-tab';
import { useProjectStore } from '@/stores/project-store';
import { useFinanceStore } from '@/stores/finance-store';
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
  const openProjectForm = useProjectStore((s) => s.openForm);
  const openInvoiceForm = useFinanceStore((s) => s.openInvoiceForm);

  if (!client) return null;

  const status = statusConfig[client.status];

  return (
    <RecordSheet open={open} onOpenChange={onOpenChange}>
      <RecordSheetHeader
        title={client.name}
        description={client.company || undefined}
        media={
          <div
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold text-white"
            style={{ backgroundColor: client.color }}
            aria-hidden
          >
            {client.name.slice(0, 1).toUpperCase()}
          </div>
        }
        meta={
          <>
            <Badge variant={status.variant}>{status.label}</Badge>
            <span className="text-[11px] text-muted-foreground">
              Client since {format(new Date(client.created_at), 'MMM yyyy')}
            </span>
            {client.email && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Mail className="h-3 w-3" />
                <span className="max-w-[16rem] truncate">{client.email}</span>
              </span>
            )}
            {client.phone && (
              <span className="num inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Phone className="h-3 w-3" />
                {client.phone}
              </span>
            )}
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2 text-xs"
            onClick={() => onEdit(client)}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        }
      />

      <Tabs
        defaultValue="overview"
        className="min-h-0 flex-1 flex-col gap-0"
      >
        <RecordSheetTabBar>
          <TabsList
            variant="line"
            className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0"
          >
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
            <TabsTrigger value="contracts">Contracts</TabsTrigger>
            <TabsTrigger value="documents">Docs</TabsTrigger>
          </TabsList>
        </RecordSheetTabBar>
        <RecordSheetBody className="min-h-0">
          <TabsContent value="overview">
            <ClientOverviewTab client={client} />
          </TabsContent>
          <TabsContent value="activity">
            <ClientActivityTab clientId={client.id} />
          </TabsContent>
          <TabsContent value="notes">
            <ClientNotesTab clientId={client.id} />
          </TabsContent>
          <TabsContent value="contracts">
            <ClientContractsTab clientId={client.id} />
          </TabsContent>
          <TabsContent value="documents">
            <ClientDocumentsTab clientId={client.id} />
          </TabsContent>
        </RecordSheetBody>
      </Tabs>

      <RecordSheetFooter>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => openProjectForm(undefined, { client_id: client.id })}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Project
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => openInvoiceForm(undefined, { client_id: client.id })}
          >
            <Receipt className="h-3.5 w-3.5" />
            Invoice
          </Button>
          <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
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
