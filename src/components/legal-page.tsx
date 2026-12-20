import type { ReactNode } from "react";

export const LEGAL_UPDATED = "December 13, 2026";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[720px] px-6 pt-14 pb-20">
      <h1 className="font-display text-4xl font-bold mb-2">{title}</h1>
      <p className="text-sm text-muted mb-10">Last updated {LEGAL_UPDATED}</p>
      <div className="space-y-4 text-ink-2 leading-relaxed [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_h2]:pt-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1">
        {children}
      </div>
    </main>
  );
}
