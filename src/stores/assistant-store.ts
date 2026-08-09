import { create } from 'zustand';

interface Seed {
  /** The pre-filled question. */
  question: string;
  /** Monotonic id so the panel can detect a *new* seed even if text repeats. */
  nonce: number;
}

interface AssistantState {
  open: boolean;
  /** Optional context label shown in the panel. */
  contextLabel: string | null;
  /** Optional seed question sent when the panel opens. */
  seed: Seed | null;
  openAssistant: (opts?: { contextLabel?: string; seedQuestion?: string }) => void;
  closeAssistant: () => void;
}

let seedCounter = 0;

export const useAssistantStore = create<AssistantState>((set) => ({
  open: false,
  contextLabel: null,
  seed: null,
  openAssistant: (opts) =>
    set((state) => ({
      ...state,
      open: true,
      contextLabel: opts?.contextLabel ?? null,
      seed: opts?.seedQuestion
        ? { question: opts.seedQuestion, nonce: ++seedCounter }
        : null,
    })),
  closeAssistant: () => set({ open: false, contextLabel: null, seed: null }),
}));
