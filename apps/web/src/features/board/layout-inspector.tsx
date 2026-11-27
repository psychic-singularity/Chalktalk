"use client";

import { useMemo } from "react";
import { useStore } from "zustand";
import type { BoardStoreApi } from "./store";
import { inspectLayout } from "./layout";

export function LayoutInspector({ store }: { store: BoardStoreApi }) {
  const document = useStore(store, (s) => s.document);
  const report = useMemo(() => inspectLayout(document), [document]);
  return (
    <section
      aria-label="Layout diagnostics"
      className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm"
    >
      <h2 className="font-semibold">Layout diagnostics</h2>
      <p data-testid="layout-summary" className="mt-2">
        {report.issues.length
          ? `${report.issues.length} layout issues found.`
          : "No unintended overlaps."}
      </p>
      <p className="mt-1 text-slate-500">
        {report.intentional.length} intentional overlaps ·{" "}
        {document.layout?.groups.length ?? 0} groups
      </p>
      {report.issues.length > 0 && (
        <ul className="mt-2 list-inside list-disc text-amber-800">
          {report.issues.map((issue, i) => (
            <li key={i}>{issue.message}</li>
          ))}
        </ul>
      )}
      {report.intentional.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer">Intentional overlaps</summary>
          <ul className="mt-2 space-y-1 text-slate-500">
            {report.intentional.map((item, i) => (
              <li key={i}>
                {item.objectIds.join(" / ")}: {item.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
