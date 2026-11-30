"use client";

import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Whiteboard } from "@/features/board/whiteboard";
import { createSessionStore } from "./store";
import type { Preferences } from "./schema";
import { VoiceInput } from "@/features/voice/voice-input";
import { TeachingAudio } from "@/features/voice/teaching-audio";
import { PlaybackMetrics } from "@/features/voice/metrics-view";

export function TeachingClassroom() {
  const [store] = useState(createSessionStore);
  const state = useStore(store);
  const [question, setQuestion] = useState("Explain binary tree");
  const [topic, setTopic] = useState("");
  const [separateFor, setSeparateFor] = useState<string | null>(null);
  const pendingCheck = state.session?.pendingCheckId ?? null;
  const replyTo =
    pendingCheck !== separateFor && !topic.trim() ? pendingCheck : null;
  const [preferences, setPreferences] = useState<Preferences>({
    language: "hinglish",
    pace: "normal",
    captionsEnabled: true,
  });
  const [pollError, setPollError] = useState<string | null>(null);
  const [speakAutomatically, setSpeakAutomatically] = useState(true);
  const turnId = state.turn?.turnId;
  const status = state.turn?.status;
  const preparingIndex = state.turn?.preparingIndex;
  const missingFirst = !!state.turn && !state.turn.segments.length;
  useEffect(() => {
    if (
      !turnId ||
      status !== "generating" ||
      (preparingIndex == null && !missingFirst)
    )
      return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        await store.getState().poll(controller.signal);
        setPollError(null);
      } catch {
        if (!controller.signal.aborted)
          setPollError(
            "Connection lost. Retrying status; the board is preserved.",
          );
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, 150);
    }
    timer = setTimeout(poll, 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [store, turnId, status, preparingIndex, missingFirst]);
  const waiting = !!state.session?.activeTurnId;
  const locked = state.busy || !!state.retry;
  const next = state.turn?.segments.find(
    (s) => s.index === state.turn!.acknowledgedIndex + 1,
  );
  return (
    <section className="space-y-5" aria-label="Text teaching classroom">
      <p aria-label="Session state" data-session-state={state.phase}>
        Session: {state.phase}
      </p>
      <p className="rounded-xl bg-amber-50 p-4 text-sm">
        {state.session
          ? state.session.mode === "fixture"
            ? "Demo · scripted text teaching, no live generation"
            : "Live · AI text teaching"
          : "Text teaching · mode shown when session starts"}
        . Speech uses live Sarvam/ElevenLabs when configured; drawings follow
        the active audio clock. Sessions expire after 60 minutes idle; reload
        starts a fresh session.
      </p>
      {state.session?.lesson && (
        <section aria-label="Current lesson" className="rounded-xl border p-4">
          <h2 className="text-xl font-semibold">
            {state.session.lesson.topic}
          </h2>
          <ul className="list-inside list-disc">
            {state.session.lesson.learningObjectives.map((objective) => (
              <li key={objective}>{objective}</li>
            ))}
          </ul>
          {state.session.lesson.outline && (
            <details>
              <summary>Lesson outline</summary>
              <ol className="list-inside list-decimal">
                {state.session.lesson.outline.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </details>
          )}
        </section>
      )}
      <div className="flex flex-wrap items-end gap-4">
        <label>
          Starting level
          <select
            aria-label="Starting level"
            className="block rounded border p-2"
            disabled={waiting || locked}
            value={preferences.proficiency ?? "unspecified"}
            onChange={(e) =>
              setPreferences({
                ...preferences,
                proficiency: e.target.value as Preferences["proficiency"],
              })
            }
          >
            <option value="unspecified">Not specified</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>
        {state.session && (
          <button
            className="rounded border px-4 py-2"
            disabled={locked}
            onClick={() => void state.start(preferences)}
          >
            Start fresh session
          </button>
        )}
        <label>
          Language
          <select
            aria-label="Language"
            className="block rounded border p-2"
            disabled={waiting || locked}
            value={preferences.language}
            onChange={(e) =>
              setPreferences({
                ...preferences,
                language: e.target.value as Preferences["language"],
              })
            }
          >
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          Pace preference
          <select
            aria-label="Pace preference"
            className="block rounded border p-2"
            disabled={waiting || locked}
            value={preferences.pace}
            onChange={(e) =>
              setPreferences({
                ...preferences,
                pace: e.target.value as Preferences["pace"],
              })
            }
          >
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={preferences.captionsEnabled}
            disabled={waiting || locked}
            onChange={(e) =>
              setPreferences({
                ...preferences,
                captionsEnabled: e.target.checked,
              })
            }
          />{" "}
          Captions preference (for future audio)
        </label>
        <button
          className="rounded bg-emerald-800 px-4 py-2 text-white disabled:opacity-50"
          disabled={waiting || locked}
          onClick={() =>
            void (state.session
              ? state.preferences(preferences)
              : state.start(preferences))
          }
        >
          {state.session ? "Save preferences" : "Start session"}
        </button>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Demo examples">
        {[
          "Explain binary tree",
          "Explain binary search in Hinglish",
          "Explain Pythagoras",
          "Explain TCP congestion control",
          "Explain gradient descent",
          "Explain the left node",
          "Highlight the second equation",
          "Remove the right subtree",
        ].map((text) => (
          <button
            className="rounded border px-3 py-2 text-sm"
            key={text}
            onClick={() => {
              setQuestion(text);
              setSeparateFor(pendingCheck);
            }}
          >
            {text}
          </button>
        ))}
      </div>
      <label className="block">
        Lesson topic (optional)
        <input
          aria-label="Lesson topic"
          className="ml-3 rounded border p-2"
          maxLength={160}
          placeholder={state.session?.lesson?.topic ?? "Use my question"}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
      </label>
      {replyTo && (
        <p>
          Answering:{" "}
          {
            state.session?.messages.find((message) => message.id === replyTo)
              ?.check
          }{" "}
          <button
            className="underline"
            onClick={() => setSeparateFor(pendingCheck)}
          >
            Ask a separate question
          </button>
        </p>
      )}
      <VoiceInput
        key={`${state.session?.id ?? "none"}:${state.session?.language ?? preferences.language}`}
        language={state.session?.language ?? preferences.language}
        disabled={!state.session}
        onTranscript={setQuestion}
        metrics={state.metrics}
        onCaptureStart={() => store.getState().beginListening()}
        onCaptureEnd={(failed) => store.getState().finishListening(failed)}
        onCapturedQuestion={async (text, contextual) => {
          if (!contextual) return;
          await store.getState().ask(text, { intent: "question" });
          if (!store.getState().error)
            setQuestion((current) => (current === text ? "" : current));
        }}
      />
      <form
        className="flex gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const submitted = question;
          void state
            .ask(question, {
              ...(topic.trim() ? { topic: topic.trim() } : {}),
              intent: replyTo ? "answer" : "question",
              ...(replyTo ? { responseToMessageId: replyTo } : {}),
            })
            .then(() => {
              if (!store.getState().error)
                setQuestion((current) =>
                  current === submitted ? "" : current,
                );
            });
        }}
      >
        <label className="grow">
          Question or check answer
          <input
            className="mt-1 block w-full rounded border p-3"
            aria-label="Question or check answer"
            maxLength={2000}
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </label>
        <button
          className="self-end rounded bg-emerald-800 px-4 py-3 text-white disabled:opacity-50"
          disabled={
            !state.session || locked || !question.trim() || state.capturing
          }
        >
          Ask
        </button>
      </form>
      <button
        type="button"
        className="rounded border px-4 py-2"
        disabled={!state.session?.resumeAvailable || locked || state.capturing}
        onClick={() =>
          void store
            .getState()
            .resume()
            .catch(() => {})
        }
      >
        Resume lesson
      </button>
      <label className="block text-sm">
        <input
          type="checkbox"
          checked={speakAutomatically}
          onChange={(event) => setSpeakAutomatically(event.target.checked)}
        />{" "}
        Speak new lessons automatically when the first segment is ready
      </label>
      {state.session?.mode === "fixture" && (
        <details className="text-sm">
          <summary>Scripted concept check answers</summary>
          <p>
            Use “A binary tree always has exactly two children” to trigger
            remediation, then “A binary tree has at most two children, so zero
            or one is allowed” to revise the hypothesis. Other answers do not
            establish mastery in this demo.
          </p>
        </details>
      )}
      {(state.error || pollError) && (
        <p role="alert">
          {state.error || pollError}{" "}
          {state.retry && (
            <button
              className="underline"
              disabled={state.busy}
              onClick={() => void state.retry?.()}
            >
              Retry same request
            </button>
          )}
        </p>
      )}
      {waiting && (
        <p>
          {next
            ? "Next text segment is ready."
            : "Preparing the next text segment…"}
        </p>
      )}
      <TeachingAudio
        key={`${state.session?.id ?? "none"}:${state.turn?.turnId ?? "none"}`}
        store={store}
        autoStart={speakAutomatically}
      />
      <PlaybackMetrics metrics={state.metrics} />
      <Whiteboard store={state.board} />
      <div aria-label="Delivered conversation" className="space-y-3">
        {state.session?.messages.map((m) => (
          <p key={m.id} className="rounded-xl border p-4">
            <strong>{m.role === "student" ? "You" : "Tutor"}: </strong>
            {m.text}
            {m.check && m.id === pendingCheck && (
              <button
                className="ml-3 underline"
                disabled={waiting || locked}
                onClick={() => {
                  setSeparateFor(null);
                  setTopic("");
                  setQuestion("");
                }}
              >
                Answer this check
              </button>
            )}
            {m.sourceReferences.map((source) => (
              <span
                className="ml-2 text-sm"
                key={`${source.documentId}-${source.chunkId}`}
              >
                Provided source {source.documentId}, page {source.page}
              </span>
            ))}
          </p>
        ))}
      </div>
      {!!state.session?.concepts.length && (
        <aside aria-label="Learning evidence">
          <h2 className="font-semibold">Session learning evidence</h2>
          {state.session.concepts.map((c) => (
            <p key={c.conceptId}>
              {c.conceptId}: {c.understanding}; misconception{" "}
              {c.misconception ?? "unknown"} · {c.evidenceMessageIds.length}{" "}
              student evidence message(s)
              {c.assessment === "model_hypothesis" &&
                " · provisional model assessment"}
              {c.description && ` · ${c.description}`}
            </p>
          ))}
        </aside>
      )}
    </section>
  );
}
