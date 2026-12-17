/**
 * Preferences store — the reference for the Zustand conventions in
 * AGENTS.md §9.
 *
 * Owns: the user's small, durable preferences (default conversion mode,
 * default PNG scale, how many recent conversions to keep). Persisted to
 * localStorage under `vectorforge-browser:preferences`.
 *
 * Must NOT own: conversions, images, SVG markup, editor state or anything
 * large — those live in IndexedDB through `src/storage/`. No `File`, `Blob`,
 * `ImageBitmap`, `Worker` or object URLs.
 *
 * Used by: conversion options (default mode), download panel (PNG scale),
 * history (recent-items limit), guided tour (whether it was seen). Read it
 * with selectors, never as a whole.
 */
import { z } from "@/lib/validation";
import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";

import { EXPORT_LIMITS, HISTORY_LIMITS } from "@/lib/config/limits";
import { CONVERSION_MODES, type ConversionMode } from "@/types/conversion";

export type PngScale = (typeof EXPORT_LIMITS.pngScales)[number];

export interface PreferencesState {
  /** Mode pre-selected for a new conversion. One of `CONVERSION_MODES`. */
  defaultMode: ConversionMode;
  /** PNG download scale factor: 1, 2 or 4. */
  pngScale: PngScale;
  /**
   * How many recent conversions to keep in IndexedDB, in items.
   * Integer in `HISTORY_LIMITS.minRecentItems`..`maxRecentItems`.
   */
  recentItemsLimit: number;
  /**
   * Whether the guided tour was finished or skipped (AGENTS.md §4.8). Once
   * true, the tour never starts by itself again; the header can replay it.
   */
  tourSeen: boolean;
}

export interface PreferencesActions {
  /** Sets the default mode. No side effects beyond persistence. */
  setDefaultMode: (mode: ConversionMode) => void;
  /** Sets the PNG scale. No side effects beyond persistence. */
  setPngScale: (scale: PngScale) => void;
  /**
   * Sets the recent-items limit, rounded and clamped to the allowed range.
   * Does not delete history itself; the history feature enforces the limit
   * the next time it saves.
   */
  setRecentItemsLimit: (limit: number) => void;
  /** Marks the guided tour as seen. No side effects beyond persistence. */
  setTourSeen: () => void;
  /** Restores every preference to its default. */
  reset: () => void;
}

export type PreferencesStore = PreferencesState & PreferencesActions;

const DEFAULT_PREFERENCES: PreferencesState = {
  defaultMode: "color",
  pngScale: 1,
  recentItemsLimit: HISTORY_LIMITS.defaultRecentItems,
  tourSeen: false,
};

/** Shape of persisted data. localStorage may hold old or edited values. */
const persistedPreferencesSchema = z.object({
  defaultMode: z.enum(CONVERSION_MODES),
  pngScale: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  recentItemsLimit: z
    .number()
    .int()
    .min(HISTORY_LIMITS.minRecentItems)
    .max(HISTORY_LIMITS.maxRecentItems),
  // Added in Phase 7; preferences stored before it have no such field.
  tourSeen: z.boolean().default(false),
});

function clampRecentItems(limit: number): number {
  if (!Number.isFinite(limit)) return HISTORY_LIMITS.defaultRecentItems;
  return Math.min(
    HISTORY_LIMITS.maxRecentItems,
    Math.max(HISTORY_LIMITS.minRecentItems, Math.round(limit)),
  );
}

export const usePreferencesStore = create<PreferencesStore>()(
  // devtools outermost so named actions show up; it is a no-op in production.
  devtools(
    persist(
      (set) => ({
        ...DEFAULT_PREFERENCES,
        setDefaultMode: (mode) => set({ defaultMode: mode }, false, "preferences/setDefaultMode"),
        setPngScale: (scale) => set({ pngScale: scale }, false, "preferences/setPngScale"),
        setRecentItemsLimit: (limit) =>
          set({ recentItemsLimit: clampRecentItems(limit) }, false, "preferences/setRecentItemsLimit"),
        setTourSeen: () => set({ tourSeen: true }, false, "preferences/setTourSeen"),
        reset: () => set(DEFAULT_PREFERENCES, false, "preferences/reset"),
      }),
      {
        name: "vectorforge-browser:preferences",
        version: 1,
        // createJSONStorage swallows a missing or blocked localStorage (private
        // browsing), so the store still works in memory.
        storage: createJSONStorage(() => localStorage),
        // Persist data only, never actions.
        partialize: ({ defaultMode, pngScale, recentItemsLimit, tourSeen }) => ({
          defaultMode,
          pngScale,
          recentItemsLimit,
          tourSeen,
        }),
        // Validate instead of trusting localStorage: invalid or corrupted data
        // falls back to the defaults rather than breaking the app.
        merge: (persisted, current) => {
          const parsed = persistedPreferencesSchema.safeParse(persisted);
          return parsed.success ? { ...current, ...parsed.data } : current;
        },
      },
    ),
    { name: "preferences", enabled: process.env.NODE_ENV === "development" },
  ),
);
