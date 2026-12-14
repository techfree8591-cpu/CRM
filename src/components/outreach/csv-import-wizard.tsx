'use client';

import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Papa from 'papaparse';
import { FileUp, Loader2, Upload } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { outreachKeys, useOutreachLeads } from '@/hooks/use-outreach';
import {
  detectColumnMapping,
  mapRowToLead,
  validateRow,
  detectInternalDuplicates,
  type ImportRow,
} from '@/lib/outreach/csv/parser';

interface CsvImportWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CsvImportWizard({ open, onOpenChange }: CsvImportWizardProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: existingLeads = [] } = useOutreachLeads();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const existingEmails = useMemo(
    () =>
      new Set(
        existingLeads
          .map((l) => l.email?.toLowerCase().trim())
          .filter((e): e is string => Boolean(e))
      ),
    [existingLeads]
  );

  const preview = useMemo(() => {
    const valid = rows.filter((r) => r.isValid && !r.isDuplicate);
    const duplicate = rows.filter((r) => r.isDuplicate);
    const alreadyInCrm = valid.filter(
      (r) => r.email && existingEmails.has(r.email.toLowerCase().trim())
    );
    return {
      total: rows.length,
      importable: valid.length - alreadyInCrm.length,
      duplicates: duplicate.length,
      invalid: rows.filter((r) => !r.isValid).length,
      alreadyInCrm: alreadyInCrm.length,
    };
  }, [rows, existingEmails]);

  const handleFile = (file: File | undefined) => {
    setError(null);
    setDone(null);
    setRows([]);
    if (!file) return;
    setFileName(file.name);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = (results.meta.fields ?? []).map((h) => h.trim());
        if (headers.length === 0) {
          setError('Could not read CSV headers.');
          return;
        }
        const mappings = detectColumnMapping(headers);
        const hasName = mappings.some(
          (m) => m.leadField === 'first_name' || m.leadField === 'last_name'
        );
        if (!hasName) {
          setError('Could not detect a name column. Include a first/last name column.');
          return;
        }
        const parsed: ImportRow[] = results.data.map((obj, idx) => {
          const rawRow = headers.map((h) => obj[h] ?? '');
          const lead = mapRowToLead(rawRow, headers, mappings);
          const errors = validateRow(lead);
          return { ...lead, rowIndex: idx, isValid: errors.length === 0, isDuplicate: false, errors };
        });
        setRows(detectInternalDuplicates(parsed));
      },
      error: (err) => setError(err.message),
    });
  };

  const handleImport = async () => {
    setImporting(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in');

      const toInsert = rows
        .filter((r) => r.isValid && !r.isDuplicate)
        .filter((r) => !(r.email && existingEmails.has(r.email.toLowerCase().trim())))
        .map((r) => ({
          user_id: user.id,
          first_name: r.first_name,
          last_name: r.last_name,
          email: r.email || null,
          company_name: r.company_name || null,
          job_title: r.job_title || null,
          company_size: r.company_size || null,
          industry: r.industry || null,
          location: r.location || null,
          website: r.website || null,
          linkedin_url: r.linkedin_url || null,
          phone: r.phone || null,
          source: r.source || 'csv_import',
          status: 'new',
          temperature: 'cold' as const,
          notes: r.notes || null,
        }));

      if (toInsert.length === 0) {
        setDone('Nothing to import — all valid rows already exist.');
        return;
      }
      const { error: insertError } = await supabase.from('leads').insert(toInsert);
      if (insertError) throw new Error(insertError.message);
      setDone(`Imported ${toInsert.length} lead${toInsert.length === 1 ? '' : 's'}.`);
      queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Import leads from CSV</DialogTitle>
          <DialogDescription>
            Columns are auto-mapped (name, email, company, LinkedIn…). Invalid rows and
            duplicates are skipped, never silently dropped without a count.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Button variant="outline" className="w-full border-dashed" onClick={() => fileRef.current?.click()}>
            <FileUp className="mr-2 h-4 w-4" />
            {fileName || 'Choose a CSV file'}
          </Button>

          {rows.length > 0 && (
            <div className="num grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                <p className="text-base font-semibold">{preview.total}</p>
                <p className="text-muted-foreground">Rows</p>
              </div>
              <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                <p className="text-base font-semibold">{preview.importable}</p>
                <p className="text-muted-foreground">Importable</p>
              </div>
              <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                <p className="text-base font-semibold">{preview.duplicates + preview.alreadyInCrm}</p>
                <p className="text-muted-foreground">Duplicates</p>
              </div>
              <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                <p className="text-base font-semibold">{preview.invalid}</p>
                <p className="text-muted-foreground">Invalid</p>
              </div>
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}
          {done && <p className="text-xs text-muted-foreground">{done}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={handleImport} disabled={importing || preview.importable === 0}>
            {importing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            Import {preview.importable > 0 ? preview.importable : ''} leads
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
