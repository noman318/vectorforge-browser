"use client";

import { useEffect } from "react";

import { useEditorStore } from "@/store/editor-store";

/** Fields where Ctrl/⌘+Z must keep its native meaning (undo typing). */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !["color", "checkbox", "radio", "range", "button"].includes(target.type);
}

/**
 * Keyboard shortcuts (AGENTS.md §4.8): Ctrl/⌘+Z undo, Ctrl/⌘+Shift+Z (or
 * Ctrl+Y) redo, Esc deselects. Active while a document is loaded.
 */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const editor = useEditorStore.getState();
      if (!editor.document || event.defaultPrevented) return;
      // A modal dialog (the guided tour) has the keyboard; the editor is inert.
      if (event.target instanceof Element && event.target.closest("dialog")) return;

      if (event.key === "Escape") {
        if (editor.selectedId !== null) editor.select(null);
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        editor.undo();
      } else if ((key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey)) {
        event.preventDefault();
        editor.redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
