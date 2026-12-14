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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createClient } from '@/lib/supabase/client';
import { outreachKeys, useOutreachLeads } from '@/hooks/use-outreach';
import { recordImportHistory } from '@/queries/outreach';
import {
  LEAD_FIELDS,
  detectColumnMapping,
  mapRowToLead,
  validateRow,
  detectInternalDuplicates,
  type ColumnMapping,
  type ImportRow,
} from '@/lib/outreach/csv/parser';

interface CsvImportWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type DupHandling = 'skip' | 'update';

export function CsvImportWizard({ open, onOpenChange }: CsvImportWizardProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: existingLeads = [] } = useOutreachLeads();
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [dupHandling, setDupHandling] = useState<DupHandling>('skip');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const existingByEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of existingLeads) {
      if (l.email) map.set(l.email.toLowerCase().trim(), l.id);
    }
    return map;
  }, [existingLeads]);

  const rows = useMemo<ImportRow[]>(() => {
    if (rawRows.length === 0) return [];
    const parsed = rawRows.map((rawRow, idx) => {
      const lead = mapRowToLead(rawRow, headers, mappings);
      const errors = validateRow(lead);
      return { ...lead, rowIndex: idx, isValid: errors.length === 0, isDuplicate: false, errors };
    });
    return detectInternalDuplicates(parsed);
  }, [rawRows, headers, mappings]);

  const preview = useMemo(() => {
    const valid = rows.filter((r) => r.isValid && !r.isDuplicate);
    const duplicate = rows.filter((r) => r.isDuplicate);
    const alreadyInCrm = valid.filter(
      (r) => r.email && existingByEmail.has(r.email.toLowerCase().trim())
    );
    return {
      total: rows.length,
      importable: dupHandling === 'skip' ? valid.length - alreadyInCrm.length : valid.length,
      duplicates: duplicate.length + (dupHandling === 'skip' ? alreadyInCrm.length : 0),
      invalid: rows.filter((r) => !r.isValid).length,
      alreadyInCrm: alreadyInCrm.length,
    };
  }, [rows, existingByEmail, dupHandling]);

  const handleFile = (file: File | undefined) => {
    setError(null);
    setDone(null);
    setHeaders([]);
    setRawRows([]);
    setMappings([]);
    if (!file) return;
    setFileName(file.name);
    Papa.parse<string[]>(file, {
      header: false,
      skipEmptyLines: true,
      complete: (results) => {
        const all = results.data as string[][];
        if (all.length < 2) {
          setError('CSV must have a header row and at least one data row.');
          return;
        }
        const hdrs = all[0].map((h) => String(h).trim());
        setHeaders(hdrs);
        setRawRows(all.slice(1).map((r) => r.map((c) => String(c ?? ''))));
        setMappings(detectColumnMapping(hdrs));
      },
      error: (err) => setError(err.message),
    });
  };

  const updateMapping = (csvColumn: string, leadField: string) => {
    setMappings((prev) => {
      const without = prev.filter((m) => m.csvColumn !== csvColumn && m.leadField !== leadField);
      if (!leadField || leadField === 'ignore') return without;
      return [...without, { csvColumn, leadField }];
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

      const valid = rows.filter((r) => r.isValid && !r.isDuplicate);
      let imported = 0;
      let updated = 0;
      let skipped = 0;

      const toInsert: Record<string, unknown>[] = [];
      const toUpdate: { id: string; patch: Record<string, unknown> }[] = [];
      for (const r of valid) {
        const emailKey = r.email?.toLowerCase().trim();
        const existingId = emailKey ? existingByEmail.get(emailKey) : undefined;
        const base = {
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
          notes: r.notes || null,
        };
        if (existingId && dupHandling === 'update') {
          toUpdate.push({ id: existingId, patch: base });
        } else if (existingId) {
          skipped++;
        } else {
          toInsert.push({ user_id: user.id, ...base, status: 'new', temperature: 'cold' });
        }
      }

      if (toInsert.length > 0) {
        const { error: insertError } = await supabase.from('leads').insert(toInsert);
        if (insertError) throw new Error(insertError.message);
        imported = toInsert.length;
      }
      for (const u of toUpdate) {
        const { error: updateError } = await supabase
          .from('leads')
          .update(u.patch)
          .eq('id', u.id);
        if (updateError) throw new Error(updateError.message);
        updated++;
      }

      await recordImportHistory({
        filename: fileName || 'import.csv',
        total_rows: rows.length,
        imported_count: imported + updated,
        duplicate_count: preview.duplicates,
        invalid_count: preview.invalid,
      });

      setDone(
        `Imported ${imported}, updated ${updated}, skipped ${skipped + preview.duplicates} duplicates, ${preview.invalid} invalid.`
      );
      queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Import leads from CSV</DialogTitle>
          <DialogDescription>
            Columns are auto-mapped — adjust any mapping, choose how duplicates are handled, then import.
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

          {headers.length > 0 && (
            <>
              <div className="space-y-2">
                <p className="text-[13px] font-medium">Column mapping</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {headers.map((h) => {
                    const mapped = mappings.find((m) => m.csvColumn === h)?.leadField || 'ignore';
                    return (
                      <div key={h} className="flex items-center gap-2">
                        <span className="num min-w-0 flex-1 truncate text-xs text-muted-foreground">{h}</span>
                        <Select value={mapped} onValueChange={(v: string | null) => updateMapping(h, v || 'ignore')}>
                          <SelectTrigger className="h-8 w-[150px] shrink-0 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ignore">Ignore</SelectItem>
                            {LEAD_FIELDS.map((f) => (
                              <SelectItem key={f.value} value={f.value}>
                                {f.label}
                                {f.required ? ' *' : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="dup-handling" className="shrink-0">
                  Duplicates (same email)
                </Label>
                <Select value={dupHandling} onValueChange={(v: string | null) => setDupHandling((v as DupHandling) || 'skip')}>
                  <SelectTrigger id="dup-handling" className="h-8 w-[220px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="skip">Skip existing</SelectItem>
                    <SelectItem value="update">Update existing</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="num grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                  <p className="text-base font-semibold">{preview.total}</p>
                  <p className="text-muted-foreground">Rows</p>
                </div>
                <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                  <p className="text-base font-semibold">{preview.importable}</p>
                  <p className="text-muted-foreground">To import</p>
                </div>
                <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                  <p className="text-base font-semibold">{preview.duplicates}</p>
                  <p className="text-muted-foreground">Duplicates</p>
                </div>
                <div className="rounded-md border border-border bg-surface-2/50 px-2 py-2">
                  <p className="text-base font-semibold">{preview.invalid}</p>
                  <p className="text-muted-foreground">Invalid</p>
                </div>
              </div>
            </>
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
