import { create } from 'zustand';
import type { Lead } from '@/types/outreach';

// UI-only state for the outreach workspace (data lives in React Query).
// selectedLead powers the RecordSheet drawer; importOpen/newCampaignOpen let
// the command palette trigger dialogs on the target page after navigation.

interface OutreachStore {
  selectedLead: Lead | null;
  importOpen: boolean;
  newCampaignOpen: boolean;
  setSelectedLead: (lead: Lead | null) => void;
  setImportOpen: (open: boolean) => void;
  setNewCampaignOpen: (open: boolean) => void;
}

export const useOutreachStore = create<OutreachStore>((set) => ({
  selectedLead: null,
  importOpen: false,
  newCampaignOpen: false,
  setSelectedLead: (lead) => set({ selectedLead: lead }),
  setImportOpen: (open) => set({ importOpen: open }),
  setNewCampaignOpen: (open) => set({ newCampaignOpen: open }),
}));
