/**
 * Editor store — the SVG being edited, its undo/redo history and the
 * selection (AGENTS.md §4.4, §4.5, §7).
 *
 * Owns: the editor document (immutable model), which result or SVG file it
 * belongs to, the undo and redo stacks of commands, the selected element,
 * and whether the latest edits were saved.
 *
 * Must NOT own: SVG markup or blobs (the document is parsed from markup held
 * in `result-svg.ts` / `source-blob.ts`), DOM nodes, or the conversion state
 * (`useConverterStore`). Not persisted: edits are saved to IndexedDB as an
 * SVG through `src/storage/` (`use-edit-persistence.ts`).
 *
 * Used by: the editor canvas and panels (`src/features/editor/components`),
 * `use-editor-document.ts` (loads documents), `use-edit-persistence.ts`
 * (saves them) and `use-editor-shortcuts.ts`.
 */
import { create } from "zustand";
import { devtools } from "zustand/middleware";

import { applyCommand, revertCommand, type EditCommand } from "@/features/editor/commands";
import type { SvgDocument } from "@/features/editor/document/model";
import { editableTexts } from "@/features/editor/document/tree";

/** Undo steps kept; older ones are dropped (the edits stay applied). */
export const UNDO_LIMIT = 200;

export interface UndoEntry {
  command: EditCommand;
  /** Changes with the same key in a row merge into this entry (see `execute`). */
  mergeKey: string | null;
}

/** `idle` until the first edit of a document; `unsaved` when there is no record to save into. */
export type EditsSaveStatus = "idle" | "saving" | "saved" | "failed" | "unsaved";

export interface EditorState {
  /**
   * What `document` was loaded from: a result ID (`ResultInfo.id`) or, for
   * SVG files, a source ID (`SourceImage.id`). `null` when nothing is loaded.
   */
  documentKey: string | null;
  /** The document being edited; `null` while loading, on error or with nothing loaded. */
  document: SvgDocument | null;
  /** User-facing reason the document could not be loaded; `null` otherwise. */
  loadError: string | null;
  /**
   * Editor IDs of the text runs the text panel lists, in document order.
   * Fixed when the document loads, so a run stays listed while its text is
   * cleared and retyped.
   */
  textIds: string[];
  /** Applied commands, oldest first; at most `UNDO_LIMIT`. */
  undoStack: UndoEntry[];
  /** Undone commands, most recently undone last. Cleared by any new edit. */
  redoStack: EditCommand[];
  /**
   * Merge key of the top undo entry while the interaction that created it
   * is still going on (e.g. a colour picker being dragged); `null` once it
   * ended or after undo/redo, so nothing merges into an older step.
   */
  openMergeKey: string | null;
  /** Editor ID of the selected shape or text run; `null` = nothing selected. */
  selectedId: string | null;
  /** The document was parsed from saved edits (a record reopened from the history). */
  fromSavedEdits: boolean;
  /** Counts changes to `document` since loading; persistence saves when it moves. */
  revision: number;
  /** How saving the latest edits went; `saving` from the moment of an edit until it is stored. */
  saveStatus: EditsSaveStatus;
}

export interface EditorActions {
  /**
   * Shows `document` for `key`, with empty history. `fromSavedEdits` when it
   * was parsed from saved edits (undo history is not saved).
   */
  load: (key: string, document: SvgDocument, fromSavedEdits?: boolean) => void;
  /** Records that the document for `key` could not be parsed. */
  loadFailed: (key: string, message: string) => void;
  /**
   * Builds a command from the current document and applies it. With a
   * `mergeKey` equal to the open one, the previous step is replaced instead:
   * it is reverted and `build` runs on the document before it, so a dragged
   * colour picker gives one undo step that started from the original colours.
   * No-op when `build` returns `null` (nothing would change).
   */
  execute: (build: (document: SvgDocument) => EditCommand | null, mergeKey?: string) => void;
  /** Ends the current interaction: the next change starts a new undo step. */
  endMerge: () => void;
  /** Reverts the latest command. */
  undo: () => void;
  /** Re-applies the latest undone command. */
  redo: () => void;
  /** Selects a shape or text run; `null` deselects. */
  select: (id: string | null) => void;
  /** Records how saving revision `revision` of `key` went; ignored when outdated. */
  saveFinished: (key: string, revision: number, status: EditsSaveStatus) => void;
  /** Marks saving as started. */
  saveStarted: (key: string) => void;
  /** Unloads the document. */
  reset: () => void;
}

export type EditorStore = EditorState & EditorActions;

const INITIAL_STATE: EditorState = {
  documentKey: null,
  document: null,
  loadError: null,
  textIds: [],
  fromSavedEdits: false,
  undoStack: [],
  redoStack: [],
  openMergeKey: null,
  selectedId: null,
  revision: 0,
  saveStatus: "idle",
};

export const canUndo = (state: EditorState) => state.document !== null && state.undoStack.length > 0;
export const canRedo = (state: EditorState) => state.document !== null && state.redoStack.length > 0;
/** Whether the document differs from what was traced or opened (saved edits, or edits this session). */
export const hasEdits = (state: EditorState) => state.fromSavedEdits || state.undoStack.length > 0;

export const useEditorStore = create<EditorStore>()(
  devtools(
    (set) => ({
      ...INITIAL_STATE,
      load: (key, document, fromSavedEdits = false) =>
        set(
          {
            ...INITIAL_STATE,
            documentKey: key,
            document,
            fromSavedEdits,
            textIds: editableTexts(document).map((entry) => entry.element.id),
          },
          false,
          "editor/load",
        ),
      loadFailed: (key, message) =>
        set({ ...INITIAL_STATE, documentKey: key, loadError: message }, false, "editor/loadFailed"),
      execute: (build, mergeKey) =>
        set(
          (state) => {
            if (!state.document) return state;
            const top = state.undoStack.at(-1);
            const merging = mergeKey !== undefined && top !== undefined && state.openMergeKey === mergeKey;
            const base = merging ? revertCommand(state.document, top.command) : state.document;
            const rest = merging ? state.undoStack.slice(0, -1) : state.undoStack;
            const command = build(base);
            if (!command) {
              // The merged change went back to where it started: drop the step.
              return merging
                ? { document: base, undoStack: rest, openMergeKey: null, revision: state.revision + 1, saveStatus: "saving" }
                : state;
            }
            return {
              document: applyCommand(base, command),
              undoStack: [...rest, { command, mergeKey: mergeKey ?? null }].slice(-UNDO_LIMIT),
              redoStack: [],
              openMergeKey: mergeKey ?? null,
              revision: state.revision + 1,
              // Unsaved until persistence stores this revision.
              saveStatus: "saving",
            };
          },
          false,
          "editor/execute",
        ),
      endMerge: () =>
        set((state) => (state.openMergeKey === null ? state : { openMergeKey: null }), false, "editor/endMerge"),
      undo: () =>
        set(
          (state) => {
            const top = state.undoStack.at(-1);
            if (!state.document || !top) return state;
            return {
              document: revertCommand(state.document, top.command),
              undoStack: state.undoStack.slice(0, -1),
              redoStack: [...state.redoStack, top.command],
              openMergeKey: null,
              revision: state.revision + 1,
              // Unsaved until persistence stores this revision.
              saveStatus: "saving",
            };
          },
          false,
          "editor/undo",
        ),
      redo: () =>
        set(
          (state) => {
            const command = state.redoStack.at(-1);
            if (!state.document || !command) return state;
            return {
              document: applyCommand(state.document, command),
              undoStack: [...state.undoStack, { command, mergeKey: null }].slice(-UNDO_LIMIT),
              redoStack: state.redoStack.slice(0, -1),
              openMergeKey: null,
              revision: state.revision + 1,
              // Unsaved until persistence stores this revision.
              saveStatus: "saving",
            };
          },
          false,
          "editor/redo",
        ),
      select: (id) => set({ selectedId: id }, false, "editor/select"),
      saveStarted: (key) =>
        set((state) => (state.documentKey === key ? { saveStatus: "saving" } : state), false, "editor/saveStarted"),
      saveFinished: (key, revision, status) =>
        set(
          (state) =>
            state.documentKey === key && state.revision === revision ? { saveStatus: status } : state,
          false,
          "editor/saveFinished",
        ),
      reset: () => set(INITIAL_STATE, false, "editor/reset"),
    }),
    {
      name: "editor",
      enabled: process.env.NODE_ENV === "development",
      // Traced documents hold thousands of elements; keep devtools fast by
      // showing only their size.
      stateSanitizer: (state: EditorState) => ({
        ...state,
        document: state.document ? `<${state.document.elements.length} top-level elements>` : null,
        undoStack: `<${state.undoStack.length} steps>`,
        redoStack: `<${state.redoStack.length} steps>`,
      }),
    },
  ),
);
