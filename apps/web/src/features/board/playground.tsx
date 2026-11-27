"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useStore } from "zustand";
import pythagoras from "../../../../../fixtures/board/pythagoras.json";
import binarySearch from "../../../../../fixtures/board/binary-search.json";
import neuralNetwork from "../../../../../fixtures/board/neural-network.json";
import { createBoardStore } from "./store";
import { emptyBoard } from "./reducer";
import { Whiteboard } from "./whiteboard";
import { createLayoutExamples, type DiagramExample } from "./layout-examples";
import { pruneLayout, type LayoutMetadata } from "./layout-schema";
import { LayoutInspector } from "./layout-inspector";
import {
  pythagorasLayout,
  binarySearchLayout,
  neuralNetworkLayout,
} from "./legacy-layouts";

const examples = {
  pythagoras: {
    name: "Pythagorean theorem",
    commands: pythagoras,
    layout: pythagorasLayout,
  },
  binarySearch: {
    name: "Binary search",
    commands: binarySearch,
    layout: binarySearchLayout,
  },
  neuralNetwork: {
    name: "Simple neural network",
    commands: neuralNetwork,
    layout: neuralNetworkLayout,
  },
  ...createLayoutExamples(),
};

const subscribeHydration = () => () => {};

export function BoardPlayground() {
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [store] = useState(createBoardStore);
  const error = useStore(store, (s) => s.error);
  const [example, setExample] = useState<keyof typeof examples>("pythagoras");
  const [commands, setCommands] = useState(JSON.stringify(pythagoras, null, 2));
  const [snapshot, setSnapshot] = useState("");
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState(
    "Load an example, then run all commands or step through them.",
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [activeLayout, setActiveLayout] = useState<LayoutMetadata | null>(
    pythagorasLayout,
  );
  const [showBounds, setShowBounds] = useState(false);

  function loadExample(key: keyof typeof examples, preview = false) {
    const selected: DiagramExample = examples[key];
    setActiveLayout(selected.layout ?? null);
    store.getState().restore(JSON.stringify(emptyBoard()));
    setCommands(JSON.stringify(selected.commands, null, 2));
    setParseError(null);
    if (preview) {
      const result = store.getState().execute(selected.commands);
      if (!result.ok) return;
      if (selected.layout)
        store
          .getState()
          .setLayout(pruneLayout(selected.layout, result.document.objects));
      setStep(selected.commands.length);
      setMessage(
        `Showing ${selected.name}. Use Load example to reset for stepping.`,
      );
    } else {
      setStep(0);
      setMessage(`${selected.name} loaded. Ready to run or step.`);
    }
  }

  function run(single: boolean) {
    setParseError(null);
    try {
      if (new TextEncoder().encode(commands).length > 262144)
        throw new Error("Command JSON exceeds 256 KiB.");
      const input: unknown = JSON.parse(commands);
      if (!Array.isArray(input) || !input.length || input.length > 200)
        throw new Error("Use an array of 1–200 commands.");
      if (single && step >= input.length) {
        setMessage("All commands have been stepped through.");
        return;
      }
      const result = store.getState().execute(single ? [input[step]] : input);
      if (result.ok) {
        if (activeLayout)
          store
            .getState()
            .setLayout(pruneLayout(activeLayout, result.document.objects));
        setStep(single ? step + 1 : input.length);
        setMessage(
          single
            ? `Applied command ${step + 1} of ${input.length}.`
            : `Applied ${input.length} commands. Re-running is idempotent.`,
        );
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Invalid JSON.");
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-emerald-700">
            ChalkTalk AI · Development only
          </p>
          <h1 className="mt-2 text-3xl font-semibold">Whiteboard playground</h1>
        </div>
        <Link className="board-tool" href="/">
          Classroom
        </Link>
      </header>
      <p className="mb-5 max-w-3xl text-sm leading-6 text-slate-600">
        Predefined JSON commands, deterministic geometry, and local board state.
        Step to see object references change. No AI, speech, or lesson timing is
        connected.
      </p>
      <fieldset disabled={!hydrated} className="min-w-0">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <label className="text-sm">
            Example{" "}
            <select
              aria-label="Example"
              value={example}
              onChange={(e) => {
                const key = e.target.value as keyof typeof examples;
                setExample(key);
                loadExample(key, true);
              }}
              className="board-tool ml-2"
            >
              {Object.entries(examples).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="board-tool"
            onClick={() => loadExample(example)}
          >
            Load example
          </button>
          <button
            type="button"
            className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white"
            onClick={() => run(false)}
          >
            Run commands
          </button>
          <button
            type="button"
            className="board-tool"
            onClick={() => run(true)}
          >
            Step command
          </button>
        </div>
        <p role="status" className="mb-4 text-sm text-slate-600">
          {message}
        </p>
        {(parseError || error) && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
          >
            {parseError ?? error}
          </p>
        )}
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showBounds}
            onChange={(e) => setShowBounds(e.target.checked)}
          />
          Show layout bounds
        </label>
        <Whiteboard store={store} showBounds={showBounds} />
        <LayoutInspector store={store} />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section>
            <label htmlFor="commands" className="font-semibold">
              Drawing commands JSON
            </label>
            <p className="my-2 text-xs text-slate-500">
              Every command needs a unique commandId. Creates accept an id, or
              generate a UUID. Mutations use objectId.
            </p>
            <textarea
              id="commands"
              spellCheck={false}
              value={commands}
              onChange={(e) => {
                setCommands(e.target.value);
                setStep(0);
              }}
              className="h-80 w-full rounded-xl border border-slate-300 bg-white p-4 font-mono text-xs"
            />
          </section>
          <section>
            <label htmlFor="snapshot" className="font-semibold">
              Board snapshot JSON
            </label>
            <div className="my-2 flex gap-2">
              <button
                type="button"
                className="board-tool text-sm"
                onClick={() => {
                  setSnapshot(store.getState().serialize());
                  setMessage(
                    "Board serialized, including IDs, revisions and tombstones.",
                  );
                }}
              >
                Serialize board
              </button>
              <button
                type="button"
                className="board-tool text-sm"
                onClick={() => {
                  setParseError(null);
                  if (store.getState().restore(snapshot)) {
                    setActiveLayout(store.getState().document.layout ?? null);
                    setMessage(
                      "Snapshot restored without replaying drawing animations.",
                    );
                  }
                }}
              >
                Restore snapshot
              </button>
            </div>
            <textarea
              id="snapshot"
              spellCheck={false}
              value={snapshot}
              onChange={(e) => setSnapshot(e.target.value)}
              className="h-80 w-full rounded-xl border border-slate-300 bg-white p-4 font-mono text-xs"
            />
          </section>
        </div>
      </fieldset>
    </main>
  );
}
