"use client";

import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Whiteboard } from "@/features/board/whiteboard";
import { createSessionStore } from "./store";
import type { Preferences } from "./schema";
import { VoiceInput } from "@/features/voice/voice-input";
import { TeachingAudio } from "@/features/voice/teaching-audio";
import { BackendStatus } from "@/components/backend-status";
import Link from "next/link";
import { PlaybackMetrics } from "@/features/voice/metrics-view";
import { ClassroomWalkthroughStage } from "@/features/stageshow/classroom-preview";

export function TeachingClassroom() {
  const [store] = useState(createSessionStore);
  const state = useStore(store);
  const [question, setQuestion] = useState("Explain binary tree");
  const [topic, setTopic] = useState("");
  const [separateFor, setSeparateFor] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);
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
    <section className="classroom" aria-label="Text teaching classroom">
      <header className="classroom-nav">
        <Link href="/" className="brand" aria-label="ChalkTalk home">
          <span className="brand-mark">C</span>ChalkTalk
          <span className="brand-ai">AI</span>
        </Link>
        <div className="nav-topic" aria-label="Current lesson">
          <h1>{state.session?.lesson?.topic ?? "Welcome to the classroom."}</h1>
          <span>
            {state.session?.mode === "fixture"
              ? "Demo \u00b7 scripted text teaching, no live generation"
              : state.session
                ? "Live \u00b7 AI text teaching"
                : "Your personal learning space"}
          </span>
        </div>
        <span
          className="session-indicator"
          aria-label="Session state"
          data-session-state={state.phase}
        >
          <span className="state-dot" />
          {
            {
              IDLE: "Ready to learn",
              LISTENING: "Listening",
              THINKING: "Thinking",
              TEACHING: "Teaching",
              INTERRUPTED: "Lesson interrupted",
              ERROR: "Needs attention",
              COMPLETED: "Lesson complete",
            }[state.phase]
          }
        </span>
      </header>
      <div className="classroom-settings">
        <details open={!state.session}>
          <summary>Session settings</summary>
          <div className="settings-grid">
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
                className="settings-secondary-btn rounded border px-4 py-2"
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
            <label className="topic-input">
              Lesson topic (optional)
              <input
                aria-label="Lesson topic"
                maxLength={160}
                placeholder={state.session?.lesson?.topic ?? "Use my question"}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </label>
            <label className="settings-checkbox">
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
              Show narration captions
            </label>
            <button
              className="settings-primary-btn rounded bg-emerald-800 px-4 py-2 text-white disabled:opacity-50"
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
          <div className="settings-footer">
            <BackendStatus />
            <Link href="/sync-demo" className="sync-demo-link">
              Circle synchronization demonstration
            </Link>
          </div>
        </details>
        <label className="auto-speech">
          <input
            type="checkbox"
            checked={speakAutomatically}
            onChange={(event) => setSpeakAutomatically(event.target.checked)}
          />{" "}
          Speak new lessons automatically when the first segment is ready
        </label>
      </div>
      <div className="classroom-workspace">
        <main className="board-workspace">
          <div className="board-context">
            <span className="eyebrow">LEARN BY SEEING</span>
            <span className="board-objective">
              {state.session?.lesson?.learningObjectives[0] ??
                "One idea at a time. Ask, listen, explore."}
            </span>
            {!state.session?.messages.length && !state.turn && !showPreview && (
              <button
                type="button"
                className="preview-restore-btn"
                onClick={() => setShowPreview(true)}
              >
                Show preview
              </button>
            )}
          </div>
          <div className="board-stage-shell">
            <Whiteboard store={state.board} />
            {!state.session?.messages.length && !state.turn && showPreview && (
              <div className="board-preview-overlay">
                <ClassroomWalkthroughStage
                  onDismiss={() => setShowPreview(false)}
                />
              </div>
            )}
          </div>
          {!state.session?.messages.length && (
            <div className="lesson-suggestions" aria-label="Demo examples">
              <span>Try a lesson</span>
              {[
                "Explain binary search in Hinglish",
                "Explain DFS using a small graph",
                "Explain BFS using a small graph",
              ].map((text) => (
                <button
                  key={text}
                  data-selected={question === text ? "true" : undefined}
                  onClick={() => {
                    setQuestion(text);
                    setSeparateFor(pendingCheck);
                  }}
                >
                  {text
                    .replace("Explain ", "")
                    .replace(" in Hinglish", "")
                    .replace(" using a small graph", "")}
                </button>
              ))}
            </div>
          )}
        </main>
        <aside className="conversation-panel" aria-label="Lesson conversation">
          <div className="panel-heading">
            <h2>Conversation</h2>
            <span>{state.session?.language ?? preferences.language}</span>
          </div>
          <div className="conversation-scroll">
            <div aria-label="Delivered conversation" className="space-y-3">
              {state.session?.messages.map((m) => (
                <p
                  key={m.id}
                  data-role={m.role}
                  className="conversation-msg rounded-xl border p-4"
                >
                  <strong>{m.role === "student" ? "You" : "Tutor"}: </strong>
                  {m.text}
                  {m.check && m.id === pendingCheck && (
                    <button
                      className="check-action-btn ml-3 underline"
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
                      className="source-ref-pill ml-2 text-sm"
                      key={`${source.documentId}-${source.chunkId}`}
                    >
                      Provided source {source.documentId}, page {source.page}
                    </span>
                  ))}
                </p>
              ))}
            </div>

            {!state.session?.messages.length && (
              <div className="conversation-empty">
                <span className="empty-symbol">?</span>
                <h3>Every question opens a door.</h3>
                <p>
                  Start a session, then ask a question or hold the microphone.
                  You can interrupt your tutor at any time.
                </p>
              </div>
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
              <p className="waiting-status">
                {next
                  ? "Next text segment is ready."
                  : "Preparing the next text segment…"}
              </p>
            )}
          </div>
          <div className="question-composer">
            {replyTo && (
              <p>
                Answering:{" "}
                {
                  state.session?.messages.find(
                    (message) => message.id === replyTo,
                  )?.check
                }{" "}
                <button
                  className="underline"
                  onClick={() => setSeparateFor(pendingCheck)}
                >
                  Ask a separate question
                </button>
              </p>
            )}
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
                  !state.session ||
                  locked ||
                  !question.trim() ||
                  state.capturing
                }
              >
                Ask
              </button>
            </form>
          </div>
        </aside>
      </div>
      <footer className="classroom-controls">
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

        <div className="playback-controls">
          <TeachingAudio
            key={`${state.session?.id ?? "none"}:${state.turn?.turnId ?? "none"}`}
            store={store}
            autoStart={speakAutomatically}
          />
          <div className="resume-lesson">
            {" "}
            <button
              type="button"
              className="rounded border px-4 py-2"
              disabled={
                !state.session?.resumeAvailable || locked || state.capturing
              }
              onClick={() =>
                void store
                  .getState()
                  .resume()
                  .catch(() => {})
              }
            >
              Resume lesson
            </button>
          </div>
        </div>
      </footer>
      <details className="session-details">
        <summary>Session details &amp; timing</summary>
        <PlaybackMetrics metrics={state.metrics} />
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

        {state.session?.mode === "fixture" && (
          <p>
            Scripted demo. Speech uses configured providers; text teaching is
            available without audio. Reload starts a fresh session.
          </p>
        )}
      </details>
    </section>
  );
}
