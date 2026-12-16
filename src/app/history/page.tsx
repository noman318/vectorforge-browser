import type { Metadata } from "next";

import { AppHeader } from "@/app/app-header";
import { HistoryList } from "@/features/history/components/history-list";

export const metadata: Metadata = {
  title: "Recent conversions · VectorForge Browser",
};

export default function HistoryPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <HistoryList />
      </main>
    </div>
  );
}
