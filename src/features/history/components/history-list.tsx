"use client";

import { Download, FolderOpen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { CHECKERBOARD } from "@/features/convert/components/preview-card";
import { StorageStatus } from "@/features/history/components/storage-status";
import {
  clearAll,
  deleteItem,
  downloadConversion,
  downloadableSvgBlobId,
  openConversion,
  setRecentItemsLimit,
} from "@/features/history/history-actions";
import { HISTORY_LIMITS } from "@/lib/config/limits";
import { MODE_PRESETS } from "@/lib/config/presets";
import { formatBytes, formatDimensions } from "@/lib/format";
import { purifySvg } from "@/lib/svg/purify";
import { readStoredBlob } from "@/storage/conversions";
import type { ConversionRecord, ConversionStatus } from "@/storage/schemas";
import { isJobRunning, useConverterStore } from "@/store/converter-store";
import { useHistoryStore } from "@/store/history-store";
import { usePreferencesStore } from "@/store/preferences-store";

const STATUS_LABELS: Record<ConversionStatus, string> = {
  uploaded: "Not converted yet",
  converting: "Converting",
  done: "Converted",
  failed: "Conversion failed",
  cancelled: "Conversion cancelled",
  interrupted: "Interrupted (the tab closed while converting)",
};

const LIMIT_CHOICES = [3, 5, 10, 20, 50] as const;

const smallButton =
  "inline-flex items-center gap-1.5 rounded-vf-md border border-vf-border-strong bg-vf-surface px-3 py-1.5 text-sm hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-60";

function describe(record: ConversionRecord): string {
  if (record.original.format === "svg") return "SVG file";
  return record.settings ? `${MODE_PRESETS[record.settings.mode].label} mode` : record.original.format.toUpperCase();
}

/** The latest picture of a record: its edits, result or original. */
function Thumbnail({ record }: { record: ConversionRecord }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const blobId = downloadableSvgBlobId(record) ?? record.original.blobId;

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    let url: string | null = null;
    let stale = false;
    void readStoredBlob(blobId)
      .then(async (blob) =>
        blob.type === "image/svg+xml"
          ? new Blob([purifySvg(await blob.text())], { type: "image/svg+xml" })
          : blob,
      )
      .then(
        (shown) => {
          if (stale) return;
          url = URL.createObjectURL(shown);
          image.src = url;
        },
        () => undefined,
      );
    return () => {
      stale = true;
      image.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
    };
  }, [blobId]);

  return (
    // eslint-disable-next-line @next/next/no-img-element -- blob URL of a stored image
    <img
      ref={imageRef}
      alt=""
      className={`size-16 shrink-0 rounded-vf-sm border border-vf-border object-contain ${CHECKERBOARD}`}
    />
  );
}

function HistoryItem({ record, converting }: { record: ConversionRecord; converting: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const message = await action();
    setBusy(false);
    setError(message);
    return message;
  };
  const created = new Date(record.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const hasSvg = downloadableSvgBlobId(record) !== null;

  return (
    <li className="flex flex-col gap-3 rounded-vf-lg border border-vf-border bg-vf-surface p-3 shadow-vf-panel sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Thumbnail record={record} />
        <div className="min-w-0">
          <p className="truncate font-medium" title={record.name}>
            {record.name}
          </p>
          <p className="text-sm text-vf-text-secondary">
            {describe(record)} · {STATUS_LABELS[record.status]}
            {record.edited ? " · Edited" : ""}
          </p>
          <p className="font-mono text-xs text-vf-text-secondary tabular-nums">
            {created} · {formatDimensions(record.original.width, record.original.height)} ·{" "}
            {formatBytes(record.original.bytes + (record.result?.bytes ?? 0) + (record.edited?.bytes ?? 0))}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || converting}
          onClick={() =>
            void run(() => openConversion(record.id)).then((message) => {
              if (message === null) router.push("/");
            })
          }
          aria-label={`Open ${record.name}`}
          title={converting ? "Cancel the running conversion first" : undefined}
          className={smallButton}
        >
          <FolderOpen aria-hidden className="size-4" />
          Open
        </button>
        <button
          type="button"
          disabled={busy || !hasSvg}
          onClick={() => void run(() => downloadConversion(record))}
          aria-label={`Download SVG of ${record.name}`}
          title={hasSvg ? undefined : "Not converted yet"}
          className={smallButton}
        >
          <Download aria-hidden className="size-4" />
          SVG
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => deleteItem(record.id))}
          aria-label={`Delete ${record.name}`}
          title="Delete"
          className={`${smallButton} text-vf-danger`}
        >
          <Trash2 aria-hidden className="size-4" />
          Delete
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-vf-danger sm:basis-full">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function ClearAll({ count }: { count: number }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button type="button" onClick={() => setConfirming(true)} className={`${smallButton} text-vf-danger`}>
          <Trash2 aria-hidden className="size-4" />
          Clear all
        </button>
        {error ? (
          <p role="alert" className="text-sm text-vf-danger">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Confirm clear all" className="flex flex-wrap items-center gap-2">
      <span className="text-sm">
        Delete all {count} {count === 1 ? "item" : "items"} and their images from this browser?
      </span>
      <button
        type="button"
        onClick={() =>
          void clearAll().then((message) => {
            setError(message);
            setConfirming(false);
          })
        }
        className="inline-flex items-center rounded-vf-md bg-vf-danger px-3 py-1.5 text-sm font-medium text-vf-on-accent hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-danger active:opacity-80"
      >
        Delete all
      </button>
      <button type="button" onClick={() => setConfirming(false)} className={smallButton}>
        Cancel
      </button>
    </div>
  );
}

function LimitField() {
  const limit = usePreferencesStore((state) => state.recentItemsLimit);
  const [error, setError] = useState<string | null>(null);
  const choices = LIMIT_CHOICES.includes(limit as (typeof LIMIT_CHOICES)[number])
    ? LIMIT_CHOICES
    : [...LIMIT_CHOICES, limit].sort((a, b) => a - b);
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-vf-text-secondary">Keep the last</span>
      <select
        value={limit}
        onChange={(event) => void setRecentItemsLimit(Number(event.target.value)).then(setError)}
        className="rounded-vf-sm border border-vf-border-strong bg-vf-surface px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
      >
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
      <span className="text-vf-text-secondary">items</span>
      {error ? (
        <span role="alert" className="text-vf-danger">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** Recent conversions kept in this browser (AGENTS.md §4.6). */
export function HistoryList() {
  const { storage, items, loadFailed } = useHistoryStore(
    useShallow((state) => ({ storage: state.storage, items: state.items, loadFailed: state.loadFailed })),
  );
  const converting = useConverterStore((state) => isJobRunning(state.jobStatus));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Recent conversions</h1>
        {storage === "available" ? (
          <div className="flex flex-wrap items-center gap-4">
            <LimitField />
            {items.length > 0 ? <ClearAll count={items.length} /> : null}
          </div>
        ) : null}
      </div>
      <p className="max-w-prose text-sm text-vf-text-secondary">
        The last {HISTORY_LIMITS.defaultRecentItems} images you worked on are kept by default, with their settings,
        results and edits. They are stored only in this browser.
      </p>

      {storage === "available" && !loadFailed ? (
        items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-vf-lg border border-dashed border-vf-border-strong bg-vf-surface p-6">
            <p>Nothing saved yet. Images you upload appear here.</p>
            <Link
              href="/"
              prefetch={false}
              className="rounded-vf-md bg-vf-accent px-4 py-2 text-sm font-medium text-vf-on-accent hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover"
            >
              Go to the converter
            </Link>
          </div>
        ) : (
          <ul aria-label="Saved items" className="flex flex-col gap-3">
            {items.map((record) => (
              <HistoryItem key={record.id} record={record} converting={converting} />
            ))}
          </ul>
        )
      ) : null}

      <footer className="mt-2 border-t border-vf-border pt-4">
        <StorageStatus />
      </footer>
    </div>
  );
}
