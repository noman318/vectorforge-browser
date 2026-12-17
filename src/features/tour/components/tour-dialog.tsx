"use client";

import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import { TOUR_STEPS, type TourTarget } from "@/features/tour/steps";
import { useTourStore } from "@/features/tour/store/tour-store";
import { isLocalStorageAvailable } from "@/storage/local-storage";
import { isJobRunning, useConverterStore } from "@/store/converter-store";
import { useEditorStore } from "@/store/editor-store";
import { usePreferencesStore } from "@/store/preferences-store";

type Placement = "top" | "bottom";

/** Gap kept above a highlighted section when scrolling to it, in px. */
const SCROLL_MARGIN = 16;

/**
 * Which tour targets the converter shows right now. Mirrors
 * `ConverterWorkspace`: settings for images (not SVG files), the editor and
 * downloads once there is a document to edit.
 */
function useAvailableTargets(): Record<TourTarget, boolean> {
  const { hasSource, svgSource } = useConverterStore(
    useShallow((state) => ({ hasSource: state.source !== null, svgSource: state.source?.format === "svg" })),
  );
  const hasDocument = useEditorStore((state) => state.document !== null);
  return {
    upload: true,
    settings: hasSource && !svgSource,
    edit: hasDocument,
    download: hasDocument,
    recent: true,
  };
}

/**
 * Scrolls `element` near the top of the viewport and returns where the
 * dialog should dock so it leaves most of the element visible. The final
 * position is computed up front, so a smooth scroll needs no waiting.
 */
function scrollToTarget(element: HTMLElement): Placement {
  const rect = element.getBoundingClientRect();
  const viewport = window.innerHeight;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - viewport);
  const scrollTop = Math.min(maxScroll, Math.max(0, window.scrollY + rect.top - SCROLL_MARGIN));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: scrollTop, behavior: reducedMotion ? "auto" : "smooth" });

  const top = rect.top + window.scrollY - scrollTop;
  const visibleMiddle = (Math.max(0, top) + Math.min(viewport, top + rect.height)) / 2;
  return visibleMiddle > viewport / 2 ? "top" : "bottom";
}

const BUTTON =
  "rounded-vf-md px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent";

/**
 * Guided tour (AGENTS.md §4.8) on the native `<dialog>`: four steps, each
 * pointing at its section (outlined and scrolled into view) or describing it
 * when it is not on the page yet. Starts by itself on the first visit; Skip,
 * Esc or Done mark it as seen. Modal, so the app cannot be used underneath.
 */
export function TourDialog() {
  const { open, step } = useTourStore(useShallow((state) => ({ open: state.open, step: state.step })));
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<Element | null>(null);
  const available = useAvailableTargets();
  const current = TOUR_STEPS[step];
  const target = current?.targets.find((name) => available[name]) ?? null;

  // First visit: start once preferences are known, unless something is
  // already running or the choice could not be remembered (blocked storage
  // would otherwise show the tour on every visit).
  useEffect(() => {
    if (!isLocalStorageAvailable()) return;
    const startIfFirstVisit = () => {
      const converter = useConverterStore.getState();
      if (
        usePreferencesStore.getState().tourSeen ||
        useTourStore.getState().open ||
        converter.uploadStatus === "importing" ||
        isJobRunning(converter.jobStatus)
      ) {
        return;
      }
      useTourStore.getState().start();
    };
    // `persist` leaves this API out when localStorage was unavailable at load.
    const persistApi = usePreferencesStore.persist as typeof usePreferencesStore.persist | undefined;
    if (!persistApi || persistApi.hasHydrated()) {
      startIfFirstVisit();
      return;
    }
    return persistApi.onFinishHydration(startIfFirstVisit);
  }, []);

  // Open and close the native dialog with the store; focus returns to where
  // it was before the tour.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocusRef.current = document.activeElement;
      dialog.showModal();
      nextRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    if (!open) {
      const previous = returnFocusRef.current;
      returnFocusRef.current = null;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    }
  }, [open]);

  // Point at the step's section: outline it, scroll it into view and dock
  // the dialog on the other half of the screen.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const element = target ? document.querySelector<HTMLElement>(`[data-tour="${target}"]`) : null;
    if (!element) {
      dialog.dataset.placement = "bottom";
      return;
    }
    element.setAttribute("data-tour-active", "");
    dialog.dataset.placement = scrollToTarget(element);
    return () => element.removeAttribute("data-tour-active");
  }, [open, target]);

  // A button that disappears or becomes disabled (Back on the first step)
  // would drop focus out of the dialog; keep it on Next.
  useEffect(() => {
    if (open && !dialogRef.current?.contains(document.activeElement)) nextRef.current?.focus();
  }, [open, step]);

  const end = () => {
    usePreferencesStore.getState().setTourSeen();
    useTourStore.getState().close();
  };

  const last = step === TOUR_STEPS.length - 1;
  const text = current ? ((target ? current.text[target] : undefined) ?? current.fallback) : "";

  return (
    <dialog
      ref={dialogRef}
      aria-label={current ? `Tour: ${current.title}` : "Tour"}
      onCancel={(event) => {
        // Esc: end the tour through the store rather than letting the
        // dialog close on its own.
        event.preventDefault();
        end();
      }}
      onClose={() => {
        // Some browsers close on a repeated Esc despite preventDefault.
        if (useTourStore.getState().open) end();
      }}
      className="fixed inset-x-4 m-0 max-h-[calc(100dvh-2rem)] w-auto max-w-none overflow-auto rounded-vf-lg border border-vf-border bg-vf-surface p-0 text-vf-text shadow-vf-popover backdrop:bg-vf-text/10 top-auto bottom-4 data-[placement=top]:top-4 data-[placement=top]:bottom-auto sm:left-auto sm:right-6 sm:w-96"
    >
      {open && current ? (
        <div className="flex flex-col gap-4 p-4">
          <div aria-live="polite" className="flex flex-col gap-1.5">
            <p className="font-mono text-xs tabular-nums text-vf-text-secondary">
              Step {step + 1} of {TOUR_STEPS.length}
            </p>
            <h2 className="text-base font-semibold">{current.title}</h2>
            <p className="text-sm text-vf-text-secondary">{text}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={end}
              className={`${BUTTON} -ml-3 text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text active:bg-vf-surface-inset`}
            >
              Skip tour
            </button>
            <div className="flex gap-2">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => useTourStore.getState().back()}
                  className={`${BUTTON} border border-vf-border-strong bg-vf-surface hover:bg-vf-surface-muted active:bg-vf-surface-inset`}
                >
                  Back
                </button>
              ) : null}
              <button
                ref={nextRef}
                type="button"
                onClick={last ? end : () => useTourStore.getState().next()}
                className={`${BUTTON} bg-vf-accent text-vf-on-accent hover:bg-vf-accent-hover active:bg-vf-accent-hover`}
              >
                {last ? "Done" : "Next"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
