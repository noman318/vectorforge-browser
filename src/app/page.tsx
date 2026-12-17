import { AppHeader } from "@/app/app-header";
import { ConverterWorkspace } from "@/features/convert/components/converter-workspace";
import { StorageStatus } from "@/features/history/components/storage-status";
import { TourDialog } from "@/features/tour/components/tour-dialog";
import { UploadPanel } from "@/features/upload/components/upload-panel";

export default function ConverterPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="sr-only">Converter</h1>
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
      <TourDialog />
    </div>
  );
}
