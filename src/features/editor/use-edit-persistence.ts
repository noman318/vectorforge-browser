"use client";

import { useEffect } from "react";

import { serializeSvg } from "@/features/editor/document/serialize-svg";
import { saveEdits } from "@/storage/conversions";
import { useConverterStore } from "@/store/converter-store";
import { useEditorStore } from "@/store/editor-store";

/** Wait this long after the last edit before saving (ms). */
const SAVE_DELAY_MS = 300;

/**
 * Saves the edited SVG into the current record (AGENTS.md §4.6: records
 * keep their edits), shortly after each change. A failed save never blocks
 * editing; the editor shows that the edits were not saved.
 */
export function useEditPersistence(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let flush: (() => void) | null = null;

    const schedule = () => {
      const { document, documentKey: key, revision } = useEditorStore.getState();
      if (!document || !key || revision === 0) return;
      clearTimeout(timer);
      flush = () => {
        flush = null;
        const editor = useEditorStore.getState();
        // Edits of an older document are no longer relevant.
        if (editor.documentKey !== key || editor.revision !== revision) return;
        const recordId = useConverterStore.getState().recordId;
        if (!recordId) {
          editor.saveFinished(key, revision, "unsaved");
          return;
        }
        editor.saveStarted(key);
        saveEdits(recordId, serializeSvg(document)).then(
          () => useEditorStore.getState().saveFinished(key, revision, "saved"),
          () => useEditorStore.getState().saveFinished(key, revision, "failed"),
        );
      };
      timer = setTimeout(() => flush?.(), SAVE_DELAY_MS);
    };

    const unsubscribeEditor = useEditorStore.subscribe((state, previous) => {
      if (state.revision !== previous.revision) schedule();
    });
    // An SVG file is saved after it opens; edits made before that are saved once it is.
    const unsubscribeConverter = useConverterStore.subscribe((state, previous) => {
      if (state.recordId && state.recordId !== previous.recordId) schedule();
    });
    // Leaving the page: save now instead of after the delay.
    const onPageHide = () => {
      clearTimeout(timer);
      flush?.();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      unsubscribeEditor();
      unsubscribeConverter();
      window.removeEventListener("pagehide", onPageHide);
      clearTimeout(timer);
    };
  }, []);
}
