"use client";

import { HardDrive, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import { formatBytes } from "@/lib/format";
import { useHistoryStore } from "@/store/history-store";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** One-line summary of what is saved in this browser, and any storage problem. */
export function StorageStatus() {
  const { storage, itemCount, skippedCount, estimate, loadFailed, refresh } = useHistoryStore(
    useShallow((state) => ({
      storage: state.storage,
      itemCount: state.items.length,
      skippedCount: state.skippedCount,
      estimate: state.estimate,
      loadFailed: state.loadFailed,
      refresh: state.refresh,
    })),
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (storage === "checking") {
    return <p className="text-sm text-vf-text-secondary">Checking browser storage…</p>;
  }

  if (storage === "unavailable") {
    return (
      <p role="status" className="flex items-start gap-2 text-sm text-vf-warning">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        Browser storage is unavailable (for example in some private browsing modes), so nothing
        will be remembered after you leave. You can still use the converter.
      </p>
    );
  }

  return (
    <div role="status" className="flex flex-col gap-1 text-sm text-vf-text-secondary">
      <p className="flex items-center gap-2">
        <HardDrive aria-hidden className="size-4 shrink-0 text-vf-text-tertiary" />
        <span>
          {loadFailed
            ? "Saved items could not be loaded."
            : `${plural(itemCount, "recent item", "recent items")} saved in this browser`}
          {estimate ? (
            <span className="font-mono tabular-nums">
              {" · "}
              {formatBytes(estimate.usageBytes)} used of {formatBytes(estimate.quotaBytes)}
            </span>
          ) : null}
        </span>
      </p>
      {skippedCount > 0 ? (
        <p className="flex items-start gap-2 text-vf-warning">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {plural(skippedCount, "saved item", "saved items")} could not be read and{" "}
          {skippedCount === 1 ? "was" : "were"} skipped.
        </p>
      ) : null}
    </div>
  );
}
