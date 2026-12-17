/**
 * Tour store — whether the guided tour (AGENTS.md §4.8) is open and which
 * step it shows.
 *
 * Owns: the open flag and the current step of this tab's tour. In memory
 * only, so it survives client-side navigation (the header's Tour button on
 * the Recent page opens it, then navigates to the converter) but not a
 * reload.
 *
 * Must NOT own: whether the tour was seen — that is a preference
 * (`usePreferencesStore.tourSeen`, localStorage). No DOM elements: the
 * dialog finds its targets itself.
 *
 * Used by: `TourDialog` (shows the steps), `AppHeader` (Tour button).
 */
import { create } from "zustand";
import { devtools } from "zustand/middleware";

import { TOUR_STEPS } from "@/features/tour/steps";

export interface TourState {
  /** Whether the tour dialog is shown. */
  open: boolean;
  /** Index of the current step, `0`..`TOUR_STEPS.length - 1`. */
  step: number;
}

export interface TourActions {
  /** Opens the tour at the first step. Restarts it if already open. */
  start: () => void;
  /** Moves to the next step; stays on the last one. */
  next: () => void;
  /** Moves to the previous step; stays on the first one. */
  back: () => void;
  /**
   * Closes the tour (finished, skipped or Esc). Does not mark it as seen —
   * the dialog does that through the preferences store.
   */
  close: () => void;
  /** Closes the tour and returns to the first step. */
  reset: () => void;
}

export type TourStore = TourState & TourActions;

const INITIAL_STATE: TourState = { open: false, step: 0 };
const LAST_STEP = TOUR_STEPS.length - 1;

export const useTourStore = create<TourStore>()(
  devtools(
    (set) => ({
      ...INITIAL_STATE,
      start: () => set({ open: true, step: 0 }, false, "tour/start"),
      next: () => set((state) => ({ step: Math.min(LAST_STEP, state.step + 1) }), false, "tour/next"),
      back: () => set((state) => ({ step: Math.max(0, state.step - 1) }), false, "tour/back"),
      close: () => set({ open: false }, false, "tour/close"),
      reset: () => set(INITIAL_STATE, false, "tour/reset"),
    }),
    { name: "tour", enabled: process.env.NODE_ENV === "development" },
  ),
);
