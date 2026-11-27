"use client";

import { useEffect, useState } from "react";
import { getHealth, type HealthResponse } from "@/lib/api/health";

export function BackendStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [status, setStatus] = useState<"checking" | "connected" | "error">(
    "checking",
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    getHealth(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setHealth(response);
          setStatus("connected");
        }
      })
      .catch(() => {
        // A timeout should show recovery UI; an unmount should not update state.
        if (active) setStatus("error");
      });
    let active = true;
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [attempt]);

  return (
    <section className="rounded-2xl border border-emerald-900/15 bg-white p-5">
      <h2 className="font-semibold">Classroom connection</h2>
      <p role="status" className="mt-3 text-sm leading-6">
        {status === "checking" && "Checking backend…"}
        {status === "connected" && `Backend connected · ${health?.mode} mode`}
        {status === "error" &&
          "Backend unavailable. Check that the API is running."}
      </p>
      <button
        type="button"
        disabled={status === "checking"}
        onClick={() => {
          setStatus("checking");
          setAttempt((value) => value + 1);
        }}
        className="mt-4 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800 disabled:opacity-50"
      >
        Check connection
      </button>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        Connection status only. AI providers are not connected in this preview.
      </p>
    </section>
  );
}
