"use client";

import { Bar, Collapse, Stage, Stream, Text, Window, type Act } from "./kit";
import "./classroom-preview.css";

type DemoState = {
  asked: boolean;
  cellsShown: number;
  focus: "none" | "mid" | "target";
  dimLeft: boolean;
  micActive: boolean;
  interrupted: boolean;
  captionMode: "idle" | "first" | "answer";
  words: number;
};

const FIRST_CAPTION = "Sorted array mein mid = 8 check karte hain.";
const ANSWER_CAPTION = "8 < 12, isliye right half check karenge.";
const FIRST_WORDS = FIRST_CAPTION.split(" ").length;
const ANSWER_WORDS = ANSWER_CAPTION.split(" ").length;

const INITIAL: DemoState = {
  asked: false,
  cellsShown: 0,
  focus: "none",
  dimLeft: false,
  micActive: false,
  interrupted: false,
  captionMode: "idle",
  words: 0,
};

const POSTER: DemoState = {
  asked: true,
  cellsShown: 5,
  focus: "target",
  dimLeft: true,
  micActive: false,
  interrupted: true,
  captionMode: "answer",
  words: ANSWER_WORDS,
};

const VALUES = [2, 4, 8, 12, 14] as const;

async function previewScript(a: Act<DemoState>) {
  await a.wait(500);
  a.mark("ask");
  await a.click("prompt");
  await a.set({ asked: true });
  await a.wait(280);

  a.mark("draw");
  for (let i = 1; i <= VALUES.length; i++) {
    a.put({ cellsShown: i });
    await a.wait(120);
  }
  await a.set({ focus: "mid", captionMode: "first", words: 0 });
  for (let w = 1; w <= FIRST_WORDS; w++) {
    a.put({ words: w });
    await a.wait(95);
  }
  await a.wait(700);

  a.mark("interrupt");
  await a.move("mic");
  await a.click("mic");
  await a.set({ micActive: true });
  await a.wait(650);
  await a.set({
    micActive: false,
    interrupted: true,
    dimLeft: true,
    focus: "target",
    captionMode: "answer",
    words: 0,
  });
  for (let w = 1; w <= ANSWER_WORDS; w++) {
    a.put({ words: w });
    await a.wait(95);
  }
  await a.wait(2200);
  await a.snap(INITIAL);
}

export function ClassroomWalkthroughStage({
  onDismiss,
}: {
  onDismiss?: () => void;
}) {
  return (
    <div className="ct-stage-card" aria-label="ChalkTalk workflow illustration">
      <div className="ct-stage-bar">
        <span className="ct-stage-label">
          <span className="ct-stage-dot" aria-hidden="true" />
          Voice-synced board preview
        </span>
        {onDismiss && (
          <button
            type="button"
            className="ct-stage-dismiss"
            onClick={onDismiss}
          >
            Hide preview
          </button>
        )}
      </div>
      <div className="ct-stage-mount" aria-hidden="true">
        <Stage
          width={640}
          height={292}
          compact={{ below: 540, width: 344, height: 248 }}
          initial={INITIAL}
          poster={POSTER}
          script={previewScript}
          cursor={{
            at: { wide: { x: 470, y: 215 }, compact: { x: 260, y: 170 } },
            style: "arrow",
            ripple: true,
          }}
        >
          {(s) => (
            <>
              <Window
                chrome="card"
                title="ChalkTalk AI · Binary search"
                className="ct-stage-hero"
              >
                <div className="ct-stage-body">
                  <div className="ct-stage-board">
                    <div className="ct-stage-board-head">
                      <span
                        className="ct-stage-pill"
                        data-target="prompt"
                        data-active={s.asked ? "true" : undefined}
                      >
                        Binary search · Hinglish
                      </span>
                      <Bar w={68} h={8} r={4} tone={2} />
                    </div>
                    <div className="ct-stage-array">
                      {VALUES.map((value, idx) => {
                        const isMid = s.focus === "mid" && value === 8;
                        const isTarget = s.focus === "target" && value === 12;
                        const focus = isMid
                          ? "mid"
                          : isTarget
                            ? "target"
                            : undefined;
                        const dim = s.dimLeft && value <= 8;
                        return (
                          <div
                            key={value}
                            className="ct-stage-cell"
                            data-shown={idx < s.cellsShown ? "true" : undefined}
                            data-focus={focus}
                            data-dim={dim ? "true" : undefined}
                          >
                            {isMid && (
                              <span className="ct-stage-tag ct-stage-tag--mid">
                                MID
                              </span>
                            )}
                            {isTarget && (
                              <span className="ct-stage-tag ct-stage-tag--target">
                                TARGET
                              </span>
                            )}
                            {value}
                          </div>
                        );
                      })}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <Bar w="34%" h={7} r={4} tone={2} />
                      <Bar w="22%" h={7} r={4} tone={3} />
                    </div>
                  </div>
                  <div className="ct-stage-side">
                    <div className="ct-stage-msg ct-stage-msg--you">
                      <span className="ct-stage-msg-role">You</span>
                      <Text>Explain binary search</Text>
                    </div>
                    <Collapse open={s.asked} reveal="drop" from="below">
                      <div className="ct-stage-msg">
                        <span className="ct-stage-msg-role">Tutor</span>
                        <Bar w="92%" h={7} r={3} tone={2} />
                        <div style={{ height: 5 }} />
                        <Bar w="68%" h={7} r={3} tone={3} />
                      </div>
                    </Collapse>
                    <Collapse open={s.interrupted} reveal="drop" from="below">
                      <div className="ct-stage-msg ct-stage-msg--you">
                        <span className="ct-stage-msg-role">Doubt</span>
                        <Text>Why skip left half?</Text>
                      </div>
                    </Collapse>
                  </div>
                </div>
              </Window>
              <div className="ct-stage-satellite">
                <span
                  className="ct-stage-mic"
                  data-target="mic"
                  data-recording={s.micActive ? "true" : undefined}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <rect x="8" y="2" width="8" height="13" rx="4" />
                    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3" />
                  </svg>
                  {s.micActive ? "Listening…" : "Interrupt"}
                </span>
                <div className="ct-stage-caption">
                  <span className="ct-stage-caption-meta">
                    {s.micActive
                      ? "Paused at current step"
                      : s.captionMode === "answer"
                        ? "Adapted answer"
                        : s.captionMode === "first"
                          ? "Synced narration"
                          : "Ask by voice or text"}
                  </span>
                  {s.captionMode === "idle" && (
                    <Bar w="84%" h={8} r={4} tone={2} />
                  )}
                  {s.captionMode === "first" && (
                    <Stream text={FIRST_CAPTION} count={s.words} />
                  )}
                  {s.captionMode === "answer" && (
                    <Stream text={ANSWER_CAPTION} count={s.words} />
                  )}
                </div>
              </div>
            </>
          )}
        </Stage>
      </div>
    </div>
  );
}
