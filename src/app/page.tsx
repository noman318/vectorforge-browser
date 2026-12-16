import { ConverterWorkspace } from "@/features/convert/components/converter-workspace";
import { StorageStatus } from "@/features/history/components/storage-status";
import { UploadPanel } from "@/features/upload/components/upload-panel";

export default function ConverterPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-vf-border bg-vf-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
          <h1 className="text-base font-semibold tracking-tight">VectorForge Browser</h1>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <p className="max-w-prose text-vf-text-secondary">
          Convert an image to SVG, remove its background, change colours and text, then download it.
          Everything runs in your browser; files never leave your device.
        </p>
        <UploadPanel />
        <ConverterWorkspace />
        <footer className="mt-auto border-t border-vf-border pt-4">
          <StorageStatus />
        </footer>
      </main>
    </div>
  );
}
