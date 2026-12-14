'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Search, Upload } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { CsvImportWizard } from '@/components/outreach/csv-import-wizard';
import { useOutreachStore } from '@/stores/outreach-store';
import { getAllProviders, type ProviderStatus } from '@/lib/outreach/providers/lead-provider';

/**
 * Lead Finder: provider status is real (ported registry). Only the built-in
 * CSV provider is implemented upstream, so sourcing = CSV import with
 * mapping/dedupe — no fake external search results are shown.
 */
export default function OutreachFinderPage() {
  const setImportOpen = useOutreachStore((s) => s.setImportOpen);
  const [providers, setProviders] = useState<
    Array<{ name: string; displayName: string; description: string; status: ProviderStatus | null }>
  >([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const all = getAllProviders();
      const withStatus = await Promise.all(
        all.map(async (p) => ({
          name: p.name,
          displayName: p.displayName,
          description: p.description,
          status: await p.getStatus().catch(() => null),
        }))
      );
      if (!cancelled) setProviders(withStatus);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Lead Finder"
          description="Source prospects, then convert them into clients when they reply."
        />
        <OutreachTabs />

        <div className="grid gap-3 md:grid-cols-2">
          {providers.map((p) => (
            <Card key={p.name} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  {p.displayName}
                </p>
                {p.status?.configured ? (
                  <Badge>
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Configured
                  </Badge>
                ) : (
                  <Badge variant="outline">Not configured</Badge>
                )}
              </div>
              <p className="text-[13px] text-muted-foreground">{p.description}</p>
              <p className="text-xs text-muted-foreground">
                {p.name === 'csv'
                  ? 'Smart column detection, validation, and de-duplication are built into the import wizard.'
                  : 'External prospecting needs a server-side provider key (LEAD_PROVIDER_API_KEY in Vercel).'}
              </p>
            </Card>
          ))}
          {providers.length === 0 && (
            <Card className="p-4 text-[13px] text-muted-foreground">
              Loading providers…
            </Card>
          )}
        </div>

        <Card className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Import prospects from CSV</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Map columns interactively, choose duplicate handling, and every import is logged to
              Import History in Settings.
            </p>
          </div>
          <Button size="sm" className="h-8 shrink-0" onClick={() => setImportOpen(true)}>
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Open CSV importer
          </Button>
        </Card>
      </div>

      <CsvImportWizard open={useOutreachStore((s) => s.importOpen)} onOpenChange={setImportOpen} />
    </DashboardLayout>
  );
}
