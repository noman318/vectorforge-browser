"use client";

import { Redo2, Undo2, X } from "lucide-react";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { changeFill, setBackground } from "@/features/editor/commands";
import { ColorField } from "@/features/editor/components/color-field";
import { PalettePanel } from "@/features/editor/components/palette-panel";
import { TextPanel } from "@/features/editor/components/text-panel";
import { findResolved } from "@/features/editor/document/tree";
import { TOUR_TARGET_CLASSES } from "@/features/tour/steps";
import { canRedo, canUndo, useEditorStore, type EditsSaveStatus } from "@/store/editor-store";

const SAVE_LABELS: Record<EditsSaveStatus, { text: string; tone: string }> = {
  idle: { text: "", tone: "" },
  saving: { text: "Saving edits…", tone: "text-vf-text-secondary" },
  saved: { text: "Edits saved in this browser", tone: "text-vf-success" },
  failed: { text: "Edits could not be saved in this browser.", tone: "text-vf-warning" },
  unsaved: { text: "Edits are not saved: this image is not stored in the browser.", tone: "text-vf-warning" },
};

const iconButton =
  "inline-flex size-9 items-center justify-center rounded-vf-md border border-vf-border-strong bg-vf-surface hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-50";

function HistoryButtons({ disabled }: { disabled: boolean }) {
  const { undoable, redoable, undo, redo } = useEditorStore(
    useShallow((state) => ({ undoable: canUndo(state), redoable: canRedo(state), undo: state.undo, redo: state.redo })),
  );
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={undo}
        disabled={disabled || !undoable}
        aria-label="Undo"
        aria-keyshortcuts="Control+Z Meta+Z"
        title="Undo (Ctrl/⌘+Z)"
        className={iconButton}
      >
        <Undo2 aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={disabled || !redoable}
        aria-label="Redo"
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
        title="Redo (Ctrl/⌘+Shift+Z)"
        className={iconButton}
      >
        <Redo2 aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/** Fill of the shape or text clicked on the canvas (AGENTS.md §4.4). */
function SelectionPanel({ disabled }: { disabled: boolean }) {
  const { selected, execute, select } = useEditorStore(
    useShallow((state) => ({
      selected: state.document && state.selectedId ? findResolved(state.document, state.selectedId) : null,
      execute: state.execute,
      select: state.select,
    })),
  );

  return (
    <section aria-label="Selected shape" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">
        Selected shape
      </h3>
      {selected ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <ColorField
            label={selected.element.kind === "text" ? "Fill of the selected text" : "Fill of the selected shape"}
            value={selected.fill ?? "#000000"}
            disabled={disabled}
            onChange={(value, mergeKey) =>
              execute((current) => changeFill(current, selected.element.id, value), mergeKey)
            }
          />
          <button
            type="button"
            onClick={() => select(null)}
            title="Deselect (Esc)"
            aria-keyshortcuts="Escape"
            className="inline-flex items-center gap-1 rounded-vf-md px-2 py-1 text-sm text-vf-text-secondary hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset"
          >
            <X aria-hidden className="size-4" />
            Deselect
          </button>
        </div>
      ) : (
        <p className="text-sm text-vf-text-secondary">Click a shape in the SVG to change only its fill.</p>
      )}
    </section>
  );
}

/** Background colour of the whole SVG, or transparent (AGENTS.md §4.4). */
function BackgroundPanel({ disabled }: { disabled: boolean }) {
  const { background, execute } = useEditorStore(
    useShallow((state) => ({ background: state.document?.background ?? null, execute: state.execute })),
  );
  /** Colour offered when switching from transparent back to a colour. */
  const [lastColor, setLastColor] = useState("#ffffff");

  return (
    <fieldset disabled={disabled} className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium">Background</legend>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="svg-background"
            checked={background === null}
            onChange={() => {
              if (background) setLastColor(background);
              execute((current) => setBackground(current, null));
            }}
            className="size-4 accent-vf-accent"
          />
          Transparent
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="svg-background"
            checked={background !== null}
            onChange={() => execute((current) => setBackground(current, lastColor))}
            className="size-4 accent-vf-accent"
          />
          Colour
        </label>
        {background ? (
          <ColorField
            label="Background colour"
            value={background}
            onChange={(value, mergeKey) => execute((current) => setBackground(current, value), mergeKey)}
          />
        ) : null}
      </div>
    </fieldset>
  );
}

const SHORTCUTS = [
  { keys: ["Ctrl/⌘", "Z"], action: "Undo" },
  { keys: ["Ctrl/⌘", "Shift", "Z"], action: "Redo" },
  { keys: ["Esc"], action: "Deselect the selected shape" },
] as const;

/** The keyboard shortcuts list (AGENTS.md §4.8). */
function ShortcutsList() {
  return (
    <details className="text-sm">
      <summary className="w-fit cursor-pointer rounded-vf-sm text-vf-text-secondary hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent">
        Keyboard shortcuts
      </summary>
      <dl className="mt-2 grid w-fit grid-cols-[auto_auto] gap-x-4 gap-y-1.5">
        {SHORTCUTS.map((shortcut) => (
          <div key={shortcut.action} className="contents">
            <dt className="flex gap-1">
              {shortcut.keys.map((key) => (
                <kbd
                  key={key}
                  className="rounded-vf-sm border border-vf-border-strong bg-vf-surface-muted px-1.5 font-mono text-xs"
                >
                  {key}
                </kbd>
              ))}
            </dt>
            <dd className="text-vf-text-secondary">{shortcut.action}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

interface EditPanelProps {
  /** The document is a traced result (no text), not an opened SVG file. */
  traced: boolean;
  /** Locked while a conversion runs: its result will replace this document. */
  disabled: boolean;
}

/** Colour and text editing with undo/redo (AGENTS.md §4.4, §4.5). Shown once a document is loaded. */
export function EditPanel({ traced, disabled }: EditPanelProps) {
  const { loaded, saveStatus } = useEditorStore(
    useShallow((state) => ({ loaded: state.document !== null, saveStatus: state.saveStatus })),
  );
  if (!loaded) return null;
  const save = SAVE_LABELS[saveStatus];

  return (
    <section
      aria-label="Edit SVG"
      data-tour="edit"
      className={`flex flex-col gap-5 rounded-vf-lg border border-vf-border bg-vf-surface p-4 shadow-vf-panel ${TOUR_TARGET_CLASSES}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-medium">Edit</h2>
          <HistoryButtons disabled={disabled} />
        </div>
        <p role="status" aria-label="Edits" className={`text-sm ${disabled ? "text-vf-text-secondary" : save.tone}`}>
          {disabled ? "Editing is paused while converting." : save.text}
        </p>
      </div>
      <ShortcutsList />
      <div className="grid gap-6 md:grid-cols-2">
        <PalettePanel disabled={disabled} />
        <div className="flex flex-col gap-6">
          <SelectionPanel disabled={disabled} />
          <BackgroundPanel disabled={disabled} />
        </div>
      </div>
      <TextPanel traced={traced} disabled={disabled} />
    </section>
  );
}
