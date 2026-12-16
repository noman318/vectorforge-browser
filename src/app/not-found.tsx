import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="text-vf-text-secondary">This page does not exist.</p>
      <Link
        href="/"
        className="rounded-vf-md bg-vf-accent px-4 py-2 text-sm font-medium text-vf-on-accent hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover"
      >
        Back to the converter
      </Link>
    </main>
  );
}
