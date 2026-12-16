"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { cancelConversion, runConversion } from "@/features/convert/run-conversion";
import { isJobRunning, useConverterStore, type JobStatus } from "@/store/converter-store";
import { useEditorStore } from "@/store/editor-store";

const STAGE_LABELS: Partial<Record<JobStatus, string>> = {
  preparing: "Preparing…",
  tracing: "Tracing…",
  optimizing: "Optimizing…",
};

/** Whole seconds since `startedAt`, updated once a second. */
function useElapsedSeconds(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

function RunningStatus({ label, startedAt }: { label: string; startedAt: number }) {
  const seconds = useElapsedSeconds(startedAt);
  return (
    <span className="flex items-center gap-2">
      <LoaderCircle aria-hidden className="size-4 animate-spin text-vf-accent motion-reduce:animate-none" />
      <span>{label}</span>
      <span className="font-mono text-vf-text-tertiary tabular-nums">{seconds} s</span>
    </span>
  );
}

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-vf-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60";

/** Convert / Cancel and the honest job status (AGENTS.md §4.2). */
export function ConversionControls() {
  const { jobStatus, jobStartedAt, jobError, result } = useConverterStore(
    useShallow((state) => ({
      jobStatus: state.jobStatus,
      jobStartedAt: state.jobStartedAt,
      jobError: state.jobError,
      result: state.result,
    })),
  );
  const edited = useEditorStore((state) => state.documentKey === result?.id && state.undoStack.length > 0);
  const running = isJobRunning(jobStatus);
  const stageLabel = STAGE_LABELS[jobStatus];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {running ? (
          <button
            type="button"
            onClick={cancelConversion}
            className={`${buttonBase} border border-vf-border-strong bg-vf-surface hover:bg-vf-surface-muted active:bg-vf-surface-inset`}
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void runConversion()}
            className={`${buttonBase} bg-vf-accent text-vf-on-accent hover:bg-vf-accent-hover active:bg-vf-accent-hover`}
          >
            {result ? "Convert again" : "Convert to SVG"}
          </button>
        )}

        <div role="status" aria-live="polite" className="text-sm text-vf-text-secondary">
          {running && stageLabel && jobStartedAt !== null ? (
            <RunningStatus label={stageLabel} startedAt={jobStartedAt} />
          ) : jobStatus === "done" && result ? (
            <span className="flex items-center gap-2 text-vf-success">
              <CircleCheck aria-hidden className="size-4" />
              Done in {(result.ms / 1000).toFixed(1)} s
            </span>
          ) : jobStatus === "cancelled" ? (
            <span>Conversion cancelled.</span>
          ) : null}
        </div>
      </div>

      {edited && !running ? (
        <p className="text-sm text-vf-text-secondary">
          Converting again makes a new result; your edits to the current one are replaced.
        </p>
      ) : null}

      {jobStatus === "failed" && jobError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-vf-md border border-vf-danger/30 bg-vf-surface px-3 py-2 text-sm text-vf-danger"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {jobError}
        </p>
      ) : null}
    </div>
  );
}
