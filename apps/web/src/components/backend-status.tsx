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
    <section className="connection-details" data-backend-status={status}>
      <h2 className="font-semibold">Classroom connection</h2>
      <p role="status" className="connection-status-text">
        <span className="connection-dot" aria-hidden="true" />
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
        className="connection-check-btn rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800 disabled:opacity-50"
      >
        Check connection
      </button>
    </section>
  );
}
