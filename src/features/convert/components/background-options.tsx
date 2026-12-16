"use client";

import { useShallow } from "zustand/react/shallow";

import { Slider } from "@/features/convert/components/slider";
import { OPTION_RANGES } from "@/lib/config/limits";
import { useConverterStore, type BackgroundPreviewInfo } from "@/store/converter-store";

interface BackgroundOptionsProps {
  /** Settings are locked while a conversion runs. */
  disabled: boolean;
}

function formatShare(share: number): string {
  const percent = Math.round(share * 100);
  return percent === 0 && share > 0 ? "less than 1 %" : `${percent} %`;
}

function PreviewSummary({ preview }: { preview: BackgroundPreviewInfo }) {
  if (preview.color === null) {
    return <>The border is already transparent, so there is no background colour to remove.</>;
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="inline-block size-3.5 shrink-0 rounded-vf-sm border border-vf-border-strong align-[-2px]"
        style={{ backgroundColor: preview.color }}
      />{" "}
      Background <span className="font-mono">{preview.color}</span>: removes{" "}
      <span className="font-mono tabular-nums">{formatShare(preview.removed)}</span> of the image.
    </>
  );
}

/** Remove background toggle, tolerance and what the preview found (AGENTS.md §4.3). */
export function BackgroundOptions({ disabled }: BackgroundOptionsProps) {
  const { enabled, tolerance, status, preview, error } = useConverterStore(
    useShallow((state) => ({
      enabled: state.options.removeBackground,
      tolerance: state.options.backgroundTolerance,
      status: state.previewStatus,
      preview: state.backgroundPreview,
      error: state.previewError,
    })),
  );
  const updateOptions = useConverterStore((state) => state.updateOptions);

  return (
    <div className="flex flex-col gap-3">
      <label className="flex cursor-pointer items-start gap-3 has-disabled:cursor-not-allowed">
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={disabled}
          onChange={(event) => updateOptions({ removeBackground: event.target.checked })}
          className="mt-0.5 size-4 shrink-0 accent-vf-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Remove background</span>
          <span className="text-sm text-vf-text-secondary">
            Makes the background transparent so it is not traced. Works best on plain or near-plain
            backgrounds; it removes the border colour, it does not detect the subject.
          </span>
        </span>
      </label>

      {enabled ? (
        <div className="flex flex-col gap-1.5 sm:pl-7">
          <Slider
            label="Tolerance"
            value={tolerance}
            display={`${tolerance} %`}
            min={OPTION_RANGES.backgroundTolerance.min}
            max={OPTION_RANGES.backgroundTolerance.max}
            disabled={disabled}
            onChange={(backgroundTolerance) => updateOptions({ backgroundTolerance })}
            hint="How different a colour may be from the background and still be removed. Raise it for shaded or noisy backgrounds; lower it if parts of the image disappear."
          />
          <p role="status" aria-label="Background removal" className="text-sm">
            {status === "failed" ? (
              <span className="text-vf-danger">{error}</span>
            ) : preview ? (
              <span className={status === "loading" ? "text-vf-text-secondary" : ""}>
                <PreviewSummary preview={preview} />
              </span>
            ) : (
              <span className="text-vf-text-secondary">Making preview…</span>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
