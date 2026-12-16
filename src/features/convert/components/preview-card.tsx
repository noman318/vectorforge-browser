import type { ReactNode } from "react";

export interface PreviewDetail {
  label: string;
  value: string;
  /** Monospace with tabular numbers (sizes, dimensions). */
  mono?: boolean;
  /** Spans both columns. */
  wide?: boolean;
}

/** Checkerboard behind images that may be transparent. */
export const CHECKERBOARD =
  "bg-[repeating-conic-gradient(var(--color-vf-surface-inset)_0_25%,var(--color-vf-surface)_0_50%)] bg-size-[16px_16px]";

interface PreviewCardProps {
  title: string;
  /** Status shown next to the title. */
  badge?: ReactNode;
  details: PreviewDetail[];
  footer?: ReactNode;
  children: ReactNode;
}

/** Card with an image area and a short details list; used for original and result. */
export function PreviewCard({ title, badge, details, footer, children }: PreviewCardProps) {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col overflow-hidden rounded-vf-lg border border-vf-border bg-vf-surface shadow-vf-panel"
    >
      <div className="flex items-center justify-between gap-2 border-b border-vf-border px-4 py-2.5">
        <h2 className="text-sm font-medium">{title}</h2>
        {badge}
      </div>
      <div className="flex min-h-64 flex-1 items-center justify-center bg-vf-surface-inset p-4">
        {children}
      </div>
      {details.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-vf-border px-4 py-3 text-sm">
          {details.map((detail) => (
            <div key={detail.label} className={detail.wide ? "col-span-2 min-w-0" : "min-w-0"}>
              <dt className="text-vf-text-secondary">{detail.label}</dt>
              <dd className={`break-all ${detail.mono ? "font-mono tabular-nums" : ""}`}>{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {footer ? <div className="border-t border-vf-border px-4 py-2.5">{footer}</div> : null}
    </section>
  );
}
