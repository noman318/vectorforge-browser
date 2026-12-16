/**
 * History store — what the app knows about browser storage and the saved
 * recent conversions.
 *
 * Owns: whether IndexedDB is usable, the list of saved records (metadata
 * only, newest first), how many stored records failed validation, and the
 * storage estimate and persistence flag.
 *
 * Must NOT own: images, SVG markup or any `Blob` — those stay in IndexedDB
 * and are read through `src/storage/` when needed. Not persisted: IndexedDB
 * is the source of truth and `refresh()` re-reads it.
 *
 * Used by: the storage status line on the converter screen, the upload flow
 * (refreshes after saving). The history page (Phase 5) will list `items`.
 */
import { create } from "zustand";
import { devtools } from "zustand/middleware";

import { listConversions } from "@/storage/conversions";
import { toStorageError } from "@/storage/errors";
import { getStorageEstimate, isStoragePersisted, type StorageEstimate } from "@/storage/quota";
import type { ConversionRecord } from "@/storage/schemas";

export type StorageAvailability = "checking" | "available" | "unavailable";

export interface HistoryState {
  /**
   * `checking` until the first `refresh()` finishes; `unavailable` when
   * IndexedDB is blocked or missing (the app still converts and downloads).
   */
  storage: StorageAvailability;
  /** Valid saved records, newest first. Empty while checking or unavailable. */
  items: ConversionRecord[];
  /** Stored records skipped because they failed validation. `>= 0`. */
  skippedCount: number;
  /** Site storage usage and quota in bytes; `null` when the browser won't say. */
  estimate: StorageEstimate | null;
  /** Whether the browser granted persistent storage (no silent eviction). */
  persisted: boolean;
  /** True when the last refresh failed for a reason other than availability. */
  loadFailed: boolean;
}

export interface HistoryActions {
  /**
   * Re-reads records, estimate and persistence from the browser. Never
   * throws: failures set `storage` to `unavailable` or `loadFailed`.
   */
  refresh: () => Promise<void>;
  /** Records that storage turned out to be unavailable mid-session. */
  markUnavailable: () => void;
  reset: () => void;
}

export type HistoryStore = HistoryState & HistoryActions;

const INITIAL_STATE: HistoryState = {
  storage: "checking",
  items: [],
  skippedCount: 0,
  estimate: null,
  persisted: false,
  loadFailed: false,
};

export const useHistoryStore = create<HistoryStore>()(
  devtools(
    (set) => ({
      ...INITIAL_STATE,
      refresh: async () => {
        try {
          const [list, estimate, persisted] = await Promise.all([
            listConversions(),
            getStorageEstimate(),
            isStoragePersisted(),
          ]);
          set(
            {
              storage: "available",
              items: list.records,
              skippedCount: list.skipped,
              estimate,
              persisted,
              loadFailed: false,
            },
            false,
            "history/refreshed",
          );
        } catch (error) {
          if (toStorageError(error).code === "unavailable") {
            set({ ...INITIAL_STATE, storage: "unavailable" }, false, "history/unavailable");
          } else {
            set({ storage: "available", loadFailed: true }, false, "history/refreshFailed");
          }
        }
      },
      markUnavailable: () =>
        set({ ...INITIAL_STATE, storage: "unavailable" }, false, "history/markUnavailable"),
      reset: () => set(INITIAL_STATE, false, "history/reset"),
    }),
    { name: "history", enabled: process.env.NODE_ENV === "development" },
  ),
);
