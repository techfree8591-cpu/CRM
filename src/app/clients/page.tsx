'use client';

import { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  Mail,
  Phone,
  Building2,
  Filter,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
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
import { ClientFormDialog } from '@/components/clients/client-form-dialog';
import { DeleteClientDialog } from '@/components/clients/delete-client-dialog';
import { ClientDetailSheet } from '@/components/clients/client-detail-sheet';
import { useClientStore } from '@/stores/client-store';
import { useClients } from '@/hooks/use-clients';

const ITEMS_PER_PAGE = 8;

const statusConfig = {
  active: { label: 'Active', variant: 'default' as const },
  inactive: { label: 'Inactive', variant: 'secondary' as const },
  archived: { label: 'Archived', variant: 'outline' as const },
};

export default function ClientsPage() {
  const {
    searchParams,
    setSearchParams,
    openForm,
    openDelete,
    getFilteredClients,
  } = useClientStore();

  // Fetch clients from Supabase
  const { data: clients = [], isLoading, error } = useClients();

  const [page, setPage] = useState(1);
  const [detailClient, setDetailClient] = useState<string | null>(null);

  const filteredClients = getFilteredClients(clients);
  const totalPages = Math.ceil(filteredClients.length / ITEMS_PER_PAGE);
  const paginatedClients = filteredClients.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  const selectedDetail = clients.find((c) => c.id === detailClient);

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
          <Skeleton className="h-[60px] w-full" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[60px]" />
            ))}
          </div>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-[100px]" />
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
          title="Failed to load clients"
          message={error.message || 'Something went wrong while fetching clients.'}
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
          title="Clients"
          description="Manage your client relationships and contact information."
          actions={
            <Button onClick={() => openForm()}>
              <Plus className="mr-2 h-4 w-4" />
              Add Client
            </Button>
          }
        />

        {/* Search & Filters */}
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search clients by name, company, or email..."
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
                  value={searchParams.status}
                  onValueChange={(v: string | null) => {
                    if (v) {
                      setSearchParams({ status: v as 'all' | 'active' | 'inactive' | 'archived' });
                      setPage(1);
                    }
                  }}
                >
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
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
                  <SelectTrigger className="w-[160px]">
                    <ArrowUpDown className="mr-2 h-4 w-4" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name-asc">Name A-Z</SelectItem>
                    <SelectItem value="name-desc">Name Z-A</SelectItem>
                    <SelectItem value="company-asc">Company A-Z</SelectItem>
                    <SelectItem value="created_at-desc">Newest First</SelectItem>
                    <SelectItem value="created_at-asc">Oldest First</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {(['active', 'inactive', 'archived'] as const).map((status) => {
            const count = clients.filter((c) => c.status === status).length;
            return (
              <Card
                key={status}
                className={`cursor-pointer transition-colors hover:bg-muted/50 ${
                  searchParams.status === status ? 'ring-2 ring-primary' : ''
                }`}
                onClick={() => {
                  setSearchParams({
                    status: searchParams.status === status ? 'all' : status,
                  });
                  setPage(1);
                }}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium capitalize">
                      {status}
                    </span>
                    <Badge variant={statusConfig[status].variant}>
                      {count}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Total</span>
                <Badge variant="default">{clients.length}</Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Client List */}
        {paginatedClients.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No clients found"
            description={
              searchParams.query || searchParams.status !== 'all'
                ? 'Try adjusting your search or filters.'
                : 'Get started by adding your first client.'
            }
            action={
              !searchParams.query && searchParams.status === 'all'
                ? { label: 'Add Client', onClick: () => openForm() }
                : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {paginatedClients.map((client) => (
              <Card
                key={client.id}
                className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20"
                onClick={() => setDetailClient(client.id)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    {/* Color Dot */}
                    <div
                      className="mt-1 h-10 w-10 shrink-0 rounded-full"
                      style={{ backgroundColor: client.color }}
                    />

                    {/* Client Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold truncate">
                          {client.name}
                        </h3>
                        <Badge variant={statusConfig[client.status].variant}>
                          {statusConfig[client.status].label}
                        </Badge>
                      </div>
                      {client.company && (
                        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Building2 className="h-3 w-3" />
                          {client.company}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                        {client.email && (
                          <span className="flex items-center gap-1">
                            <Mail className="h-3 w-3" />
                            {client.email}
                          </span>
                        )}
                        {client.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {client.phone}
                          </span>
                        )}
                        {client.website && (
                          <span className="flex items-center gap-1">
                            <ExternalLink className="h-3 w-3" />
                            {client.website.replace(/^https?:\/\//, '')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openForm(client);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDelete(client);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(page - 1) * ITEMS_PER_PAGE + 1} to{' '}
              {Math.min(page * ITEMS_PER_PAGE, filteredClients.length)} of{' '}
              {filteredClients.length} clients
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

      {/* Client Detail Sheet */}
      <ClientDetailSheet
        client={selectedDetail ?? null}
        open={!!detailClient}
        onOpenChange={(open) => !open && setDetailClient(null)}
        onEdit={(client) => {
          setDetailClient(null);
          openForm(client);
        }}
      />

      {/* Form & Delete Dialogs */}
      <ClientFormDialog />
      <DeleteClientDialog />
    </DashboardLayout>
  );
}
