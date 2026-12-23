import { create } from 'zustand';
import type { PendingUpdate } from '@/core/ipc/update';

/**
 * A downloaded update, as the renderer knows it.
 *
 * Held in a store rather than inside the notice because two places act on it:
 * the notice in the corner, and the About panel's "check for updates", which
 * has to be able to bring a snoozed notice back when the answer is "ready".
 */
interface UpdateState {
  pending: PendingUpdate | null;
  /** Epoch ms until which "Later" keeps the notice hidden. */
  snoozedUntil: number;
  setPending: (pending: PendingUpdate) => void;
  snooze: (until: number) => void;
  unsnooze: () => void;
}

export const useUpdateStore = create<UpdateState>((set) => ({
  pending: null,
  snoozedUntil: 0,
  setPending: (pending) => set({ pending }),
  snooze: (snoozedUntil) => set({ snoozedUntil }),
  unsnooze: () => set({ snoozedUntil: 0 }),
}));
