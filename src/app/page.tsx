export default function ConverterPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-vf-border bg-vf-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
          <h1 className="text-base font-semibold tracking-tight">VectorForge Browser</h1>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-10">
        <p className="max-w-prose text-vf-text-secondary">
          Convert an image to SVG, remove its background, change colours and text, then download it.
          Everything runs in your browser; files never leave your device.
        </p>
      </main>
    </div>
  );
}
