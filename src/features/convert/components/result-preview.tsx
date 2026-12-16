"use client";

import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import { CHECKERBOARD, PreviewCard } from "@/features/convert/components/preview-card";
import { getResultSvg } from "@/features/convert/result-svg";
import { formatBytes, formatDimensions } from "@/lib/format";
import { purifySvg } from "@/lib/svg/purify";
import { isJobRunning, useConverterStore } from "@/store/converter-store";

/**
 * The traced SVG. Rendered as an `<img>` from a blob URL — scripts never run
 * in image documents — after DOMPurify's second sanitising pass.
 */
export function ResultPreview() {
  const { result, running } = useConverterStore(
    useShallow((state) => ({ result: state.result, running: isJobRunning(state.jobStatus) })),
  );
  const imageRef = useRef<HTMLImageElement>(null);
  const resultId = result?.id;

  useEffect(() => {
    const image = imageRef.current;
    const svg = resultId ? getResultSvg(resultId) : null;
    if (!image || !svg) return;
    const url = URL.createObjectURL(new Blob([purifySvg(svg)], { type: "image/svg+xml" }));
    image.src = url;
    return () => {
      image.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [resultId]);

  return (
    <PreviewCard
      title="SVG result"
      badge={
        result && running ? (
          <span className="text-xs text-vf-text-tertiary">Previous result</span>
        ) : null
      }
      details={
        result
          ? [
              { label: "Shapes", value: result.shapes.toLocaleString("en-US"), mono: true },
              { label: "SVG size", value: formatBytes(result.bytes), mono: true },
              { label: "Dimensions", value: formatDimensions(result.width, result.height), mono: true, wide: true },
            ]
          : []
      }
    >
      {result ? (
        // eslint-disable-next-line @next/next/no-img-element -- blob URL of sanitised SVG markup
        <img
          ref={imageRef}
          alt="Traced SVG result"
          width={result.width}
          height={result.height}
          className={`h-auto max-h-[60vh] w-auto max-w-full object-contain ${CHECKERBOARD} ${running ? "opacity-50" : ""}`}
        />
      ) : (
        <p className="max-w-xs text-center text-sm text-vf-text-secondary">
          {running
            ? "The result appears here when tracing finishes."
            : "Choose your settings and convert. The SVG appears here, next to the original."}
        </p>
      )}
    </PreviewCard>
  );
}
