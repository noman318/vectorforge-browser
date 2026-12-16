"use client";

import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import { getResultSvg } from "@/features/convert/result-svg";
import { parseSvgDocument } from "@/features/editor/document/parse-svg";
import { getSavedEdits } from "@/features/editor/saved-edits";
import { getSourceBlob } from "@/features/upload/source-blob";
import { useConverterStore } from "@/store/converter-store";
import { useEditorStore } from "@/store/editor-store";

const LOAD_ERROR = "This SVG could not be opened for editing.";

/**
 * Keeps the editor on the right document: the latest conversion result, or
 * the uploaded file itself when it is an SVG — or their saved edits when a
 * record was reopened. A new result or upload replaces the document (and
 * its history). Mount once, in the workspace.
 */
export function useEditorDocument(): void {
  const { key, svgSource } = useConverterStore(
    useShallow((state) => {
      const svgSource = state.source?.format === "svg";
      return { key: svgSource ? (state.source?.id ?? null) : (state.result?.id ?? null), svgSource };
    }),
  );

  useEffect(() => {
    const editor = useEditorStore.getState();
    if (!key) {
      if (editor.documentKey !== null) editor.reset();
      return;
    }
    if (editor.documentKey === key) return;

    let stale = false;
    const markup = svgSource
      ? (getSourceBlob(key)?.text() ?? Promise.resolve(null))
      : Promise.resolve(getResultSvg(key));
    markup.then(
      (svg) => {
        if (stale) return;
        const edits = getSavedEdits(key);
        if (edits !== null) {
          try {
            useEditorStore.getState().load(key, parseSvgDocument(edits), true);
            return;
          } catch {
            // Unreadable saved edits: open the original instead.
          }
        }
        try {
          if (svg === null) throw new Error("No markup");
          useEditorStore.getState().load(key, parseSvgDocument(svg));
        } catch {
          useEditorStore.getState().loadFailed(key, LOAD_ERROR);
        }
      },
      () => {
        if (!stale) useEditorStore.getState().loadFailed(key, LOAD_ERROR);
      },
    );
    return () => {
      stale = true;
    };
  }, [key, svgSource]);
}
