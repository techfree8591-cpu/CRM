import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type { Client } from '@/types/database';
import type { ClientFormData } from '@/validations/client';

const supabase = createClient();

// Fetch all clients for the current user
export async function fetchClients(): Promise<Client[]> {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching clients:', error);
    throw new Error(error.message);
  }

  return data || [];
}

// Fetch a single client by ID
export async function fetchClient(id: string): Promise<Client | null> {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching client:', error);
    throw new Error(error.message);
  }

  return data;
}

// Create a new client
export async function createClientRecord(data: ClientFormData): Promise<Client> {
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Not authenticated');
  }

  const { data: newClient, error } = await supabase
    .from('clients')
    .insert({
      user_id: user.id,
      name: data.name,
      company: data.company || null,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      notes: data.notes || null,
      status: data.status,
      color: data.color,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating client:', error);
    throw new Error(error.message);
  }

  // Feed the dashboard activity feed / client timeline (never blocks the write)
  void logActivity({
    entityType: 'client',
    entityId: newClient.id,
    action: 'created',
    description: `Created client ${newClient.name}`,
    metadata: { name: newClient.name },
  });

  return newClient;
}

// Update an existing client
export async function updateClientRecord(id: string, data: ClientFormData): Promise<Client> {
  const { data: updatedClient, error } = await supabase
    .from('clients')
    .update({
      name: data.name,
      company: data.company || null,
      email: data.email || null,
      phone: data.phone || null,
      website: data.website || null,
      address: data.address || null,
      notes: data.notes || null,
      status: data.status,
      color: data.color,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating client:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: updatedClient.id,
    action: 'updated',
    description: `Updated client ${updatedClient.name}`,
    metadata: { name: updatedClient.name },
  });

  return updatedClient;
}

// Delete a client
export async function deleteClientRecord(id: string): Promise<void> {
  // Capture the name first so the activity log stays readable
  const { data: existing } = await supabase
    .from('clients')
    .select('name')
    .eq('id', id)
    .maybeSingle();

  // Paid invoices are locked financial history (DB trigger). The cascade
  // from client -> invoices would abort the whole delete, so check first
  // and surface a clear message instead of a raw trigger error.
  const { data: paidInvoices, error: invoiceError } = await supabase
    .from('invoices')
    .select('id')
    .eq('client_id', id)
    .eq('status', 'paid')
    .limit(1);

  if (invoiceError) {
    console.error('Error checking client invoices:', invoiceError);
    throw new Error(invoiceError.message);
  }

  if ((paidInvoices?.length ?? 0) > 0) {
    throw new Error(
      'This client has paid invoices, which are locked financial history. ' +
        'Delete the paid invoices in Finance first, or archive the client instead.'
    );
  }

  const { error } = await supabase
    .from('clients')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error deleting client:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'client',
    entityId: id,
    action: 'deleted',
    description: `Deleted client ${existing?.name ?? '(unknown)'}`,
    metadata: { name: existing?.name ?? null },
  });
}
