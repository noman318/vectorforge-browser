/**
 * The four steps of the guided tour (AGENTS.md §4.8). Each step points at
 * the first of its `targets` that is on the page (elements marked with
 * `data-tour="<target>"`); when none is, it shows `fallback`, which
 * describes the section instead.
 */
export type TourTarget = "upload" | "settings" | "edit" | "download" | "recent";

export interface TourStep {
  title: string;
  /** Targets in order of preference. */
  targets: readonly TourTarget[];
  /** Text per target, shown while that target is highlighted. */
  text: Partial<Record<TourTarget, string>>;
  /** Text when no target is on the page yet. */
  fallback: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    title: "Upload",
    targets: ["upload"],
    text: {
      upload:
        "Drop an image here or choose one: PNG, JPEG, WebP or BMP to convert, or an SVG file to edit. Files never leave your device.",
    },
    fallback:
      "Add an image on the converter: PNG, JPEG, WebP or BMP to convert, or an SVG file to edit. Files never leave your device.",
  },
  {
    title: "Settings and Convert",
    targets: ["settings"],
    text: {
      settings:
        "Pick a mode — Colour, Black & white or Photo — and adjust the detail. Remove background clears plain backgrounds. Then press Convert to SVG.",
    },
    fallback:
      "Once an image is added, settings appear here: pick a mode, optionally remove a plain background, then press Convert to SVG. SVG files skip this step.",
  },
  {
    title: "Edit",
    targets: ["edit"],
    text: {
      edit: "Click a colour to change every shape that uses it, or click a shape to change just that one. Text in SVG files can be edited too. Ctrl/⌘+Z undoes.",
    },
    fallback:
      "After converting, an editor appears: change every shape of one colour at once, a single shape, the background, or text in SVG files. Ctrl/⌘+Z undoes.",
  },
  {
    title: "Download and Recent",
    targets: ["download", "recent"],
    text: {
      download:
        "Download the result as SVG, or as PNG at 1×, 2× or 4×. Your conversions are kept in this browser under Recent.",
      recent:
        "Results download as SVG or PNG. Your conversions are kept in this browser: open Recent to reopen, download or delete them.",
    },
    fallback:
      "Results download as SVG or PNG. Your conversions are kept in this browser: open Recent to reopen, download or delete them.",
  },
];

/**
 * Classes for every tour target: an outline while the tour highlights it
 * (`data-tour-active`). Kept here so Tailwind sees them and every target
 * looks the same.
 */
export const TOUR_TARGET_CLASSES =
  "scroll-mt-4 data-tour-active:outline-3 data-tour-active:outline-offset-4 data-tour-active:outline-vf-accent";
