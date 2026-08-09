'use client';

import { useRef, useState } from 'react';
import { FileUp, FileText, Download, Trash2, Loader2, Paperclip, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  useProjectDocuments,
  useUploadProjectDocument,
  useDeleteProjectDocument,
} from '@/hooks/use-project-detail';
import { getProjectDocumentSignedUrl } from '@/queries/project-detail';
import type { Document } from '@/types/database';

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProjectDocumentsTab({ projectId }: { projectId: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [downloadId, setDownloadId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useProjectDocuments(projectId);
  const uploadDoc = useUploadProjectDocument(projectId);
  const deleteDoc = useDeleteProjectDocument(projectId);

  const handleUpload = async () => {
    if (!selectedFile) return;
    setActionError(null);
    try {
      await uploadDoc.mutateAsync(selectedFile);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleDownload = async (doc: Document) => {
    setDownloadId(doc.id);
    setActionError(null);
    try {
      // Private bucket: files are only ever served through short-lived signed URLs.
      const url = await getProjectDocumentSignedUrl(doc);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not generate download link');
    } finally {
      setDownloadId(null);
    }
  };

  const handleDelete = async (doc: Document) => {
    setDeleteId(doc.id);
    setActionError(null);
    try {
      await deleteDoc.mutateAsync(doc);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Uploader */}
      <div className="rounded-lg border p-4">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Paperclip className="h-4 w-4 text-muted-foreground" />
              {selectedFile ? selectedFile.name : 'Upload a file'}
            </p>
            {selectedFile && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatBytes(selectedFile.size)} · stored in a private bucket
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              Choose File
            </Button>
            <Button size="sm" disabled={!selectedFile || uploadDoc.isPending} onClick={handleUpload}>
              {uploadDoc.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="mr-2 h-4 w-4" />
              )}
              Upload
            </Button>
          </div>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionError}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[64px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load documents"
          message={error?.message || 'Could not load project files.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No files yet"
          description="Upload deliverables, briefs, and other project files. Downloads use secure, expiring links."
          className="py-8"
        />
      ) : (
        <div className="space-y-2">
          {data.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-3 rounded-lg border p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{doc.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(doc.created_at), 'MMM d, yyyy')}
                    {doc.file_size ? ` · ${formatBytes(doc.file_size)}` : ''}
                    {doc.file_type ? ` · ${doc.file_type.split('/')[1]?.toUpperCase() || doc.file_type}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={downloadId === doc.id}
                  onClick={() => handleDownload(doc)}
                  title="Download"
                >
                  {downloadId === doc.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={deleteId === doc.id}
                  onClick={() => handleDelete(doc)}
                  title="Delete"
                >
                  {deleteId === doc.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-destructive" />
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
