'use client';

import Link from 'next/link';
import { Search, Upload } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { useOutreachStore } from '@/stores/outreach-store';

/**
 * Lead Finder: no external prospecting provider is connected in v1.1 Phase 3
 * (the ported lead-provider is interface-only). This page intentionally does
 * not fake search results — CSV import is the supported sourcing path.
 */
export default function OutreachFinderPage() {
  const setImportOpen = useOutreachStore((s) => s.setImportOpen);

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Lead Finder"
          description="Source prospects, then convert them into clients when they reply."
        />
        <OutreachTabs />
        <EmptyState
          compact
          icon={Search}
          title="No prospecting provider connected"
          description="Finder searches need a server-side lead-provider API key (LEAD_PROVIDER_API_KEY in Vercel). Until then, import leads from CSV — mapping, validation, and de-duplication are built in."
          action={{ label: 'Import leads CSV', onClick: () => setImportOpen(true) }}
        />
        <div className="flex justify-center">
          <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" render={<Link href="/outreach/leads" />}>
            <Upload className="h-3.5 w-3.5" />
            Go to leads
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
