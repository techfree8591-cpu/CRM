import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type { Activity, Contract, Document, Invoice, Note } from '@/types/database';
import type { ClientContractFormData, ClientNoteFormData } from '@/validations/client';

const supabase = createClient();
const DOC_BUCKET = 'client-documents';

// ============================================================
// REVENUE — paid invoices only (the truthful freelancer metric)
// ============================================================

export interface ClientRevenue {
  total: number;
  paidInvoices: number;
  outstandingTotal: number;
  outstandingCount: number;
}

export async function fetchClientRevenue(clientId: string): Promise<ClientRevenue> {
  const { data, error } = await supabase
    .from('invoices')
    .select('total, status')
    .eq('client_id', clientId);

  if (error) {
    console.error('Error fetching client revenue:', error);
    throw new Error(error.message);
  }

  const invoices = (data || []) as Pick<Invoice, 'total' | 'status'>[];
  const paid = invoices.filter((i) => i.status === 'paid');
  const outstanding = invoices.filter((i) => i.status === 'sent' || i.status === 'overdue');

  return {
    total: paid.reduce((sum, i) => sum + Number(i.total || 0), 0),
    paidInvoices: paid.length,
    outstandingTotal: outstanding.reduce((sum, i) => sum + Number(i.total || 0), 0),
    outstandingCount: outstanding.length,
  };
}

// ============================================================
// ACTIVITY TIMELINE (client-scoped)
// ============================================================

export async function fetchClientActivities(clientId: string): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'client')
    .eq('entity_id', clientId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Error fetching client activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

// ============================================================
// NOTES (meeting notes & general notes)
// ============================================================

export async function fetchClientNotes(clientId: string): Promise<Note[]> {
  const { data, error } = await supabase
    .from('notes')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching client notes:', error);
    throw new Error(error.message);
  }

  return (data || []) as Note[];
}

export async function createClientNote(clientId: string, input: ClientNoteFormData): Promise<Note> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: note, error } = await supabase
    .from('notes')
    .insert({
      user_id: user.id,
      client_id: clientId,
      title: input.title,
      content: input.content || null,
      note_type: input.note_type,
      tags: [],
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating client note:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: clientId,
    action: 'note_added',
    description: `Added ${note.note_type} note: ${note.title}`,
    metadata: { note_id: note.id, title: note.title, note_type: note.note_type },
  });

  return note;
}

export async function deleteClientNote(note: Note): Promise<void> {
  const { error } = await supabase.from('notes').delete().eq('id', note.id);

  if (error) {
    console.error('Error deleting client note:', error);
    throw new Error(error.message);
  }

  if (note.client_id) {
    void logActivity({
      entityType: 'client',
      entityId: note.client_id,
      action: 'note_deleted',
      description: `Deleted note: ${note.title}`,
      metadata: { note_id: note.id, title: note.title },
    });
  }
}

// ============================================================
// CONTRACTS
// ============================================================

export async function fetchClientContracts(clientId: string): Promise<Contract[]> {
  const { data, error } = await supabase
    .from('contracts')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching client contracts:', error);
    throw new Error(error.message);
  }

  return (data || []) as Contract[];
}

export async function createClientContract(
  clientId: string,
  input: ClientContractFormData
): Promise<Contract> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const value = input.value && input.value !== '' ? Number(input.value) : null;

  const { data: contract, error } = await supabase
    .from('contracts')
    .insert({
      user_id: user.id,
      client_id: clientId,
      title: input.title,
      content: input.content || null,
      status: input.status,
      start_date: input.start_date || null,
      end_date: input.end_date || null,
      value,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating client contract:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: clientId,
    action: 'contract_added',
    description: `Added contract: ${contract.title}`,
    metadata: { contract_id: contract.id, title: contract.title, status: contract.status },
  });

  return contract;
}

export async function deleteClientContract(contract: Contract): Promise<void> {
  const { error } = await supabase
    .from('contracts')
    .delete()
    .eq('id', contract.id);

  if (error) {
    console.error('Error deleting client contract:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: contract.client_id,
    action: 'contract_deleted',
    description: `Deleted contract: ${contract.title}`,
    metadata: { contract_id: contract.id, title: contract.title },
  });
}

// ============================================================
// DOCUMENTS (Supabase Storage)
// ============================================================

export async function fetchClientDocuments(clientId: string): Promise<Document[]> {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching client documents:', error);
    throw new Error(error.message);
  }

  return (data || []) as Document[];
}

export async function uploadClientDocument(clientId: string, file: File): Promise<Document> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(DOC_BUCKET)
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (uploadError) {
    console.error('Error uploading client document:', uploadError);
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  const { data: doc, error } = await supabase
    .from('documents')
    .insert({
      user_id: user.id,
      client_id: clientId,
      name: file.name,
      file_url: path,
      file_type: file.type || null,
      file_size: file.size,
      folder: '/',
    })
    .select()
    .single();

  if (error) {
    console.error('Error saving document record:', error);
    // Best-effort cleanup of the orphaned object
    await supabase.storage.from(DOC_BUCKET).remove([path]).catch(() => {});
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: clientId,
    action: 'document_added',
    description: `Uploaded document: ${file.name}`,
    metadata: { document_id: doc.id, name: file.name, size: file.size },
  });

  return doc;
}

export async function deleteClientDocument(doc: Document): Promise<void> {
  // Remove the object first; the row delete is the source of truth.
  const { error: storageError } = await supabase.storage
    .from(DOC_BUCKET)
    .remove([doc.file_url]);

  const { error } = await supabase.from('documents').delete().eq('id', doc.id);

  if (error) {
    console.error('Error deleting document record:', error);
    throw new Error(error.message);
  }

  if (storageError) {
    console.warn('Document row deleted but storage object may remain:', storageError.message);
  }

  if (doc.client_id) {
    void logActivity({
      entityType: 'client',
      entityId: doc.client_id,
      action: 'document_deleted',
      description: `Deleted document: ${doc.name}`,
      metadata: { document_id: doc.id, name: doc.name },
    });
  }
}

/** Generate a short-lived signed URL for a private document. */
export async function getDocumentSignedUrl(doc: Document): Promise<string> {
  const { data, error } = await supabase.storage
    .from(DOC_BUCKET)
    .createSignedUrl(doc.file_url, 3600);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Could not generate download link');
  }

  return data.signedUrl;
}
