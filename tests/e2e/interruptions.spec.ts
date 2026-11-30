import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";

// Requires the explicitly controlled tests.interruptions_app server, never live providers.
test.skip(
  !process.env.M5_E2E,
  "Run with M5_E2E=1 and the authored interruption fixture API",
);
test.describe.configure({ mode: "default" });
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

const API = "http://127.0.0.1:8014";
const QUESTION = "Why does the congestion window double every RTT?";
type MediaProbe = {
  audio: HTMLMediaElement[];
  playing: { id: number; at: number }[];
  paused: { id: number; at: number }[];
  presses: number[];
};
type Session = {
  id: string;
  epoch: number;
  activeTurnId: string | null;
  currentTurnId?: string | null;
  state: string;
  board: {
    revision: number;
    objects: { id: string; data: { kind: string }; revision: number }[];
  };
  messages: { text: string; interrupted?: boolean }[];
  resumeAvailable: boolean;
};

async function controls(
  request: APIRequestContext,
  generationDelaySeconds = 0,
  ttsDelaySeconds = 0,
) {
  expect(
    (
      await request.post(`${API}/test/controls`, {
        data: { generationDelaySeconds, ttsDelaySeconds },
      })
    ).ok(),
  ).toBe(true);
}
async function canonical(page: Page, id: string): Promise<Session> {
  return page.request
    .get(`${API}/api/v1/sessions/${id}`)
    .then((response) => response.json());
}
async function instrument(page: Page) {
  await page.addInitScript(() => {
    const target = window as typeof window & { __m5: MediaProbe };
    target.__m5 = { audio: [], playing: [], paused: [], presses: [] };
    const play = HTMLMediaElement.prototype.play,
      pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = function () {
      if (!target.__m5.audio.includes(this)) {
        const id = target.__m5.audio.push(this) - 1;
        this.addEventListener("playing", () => {
          if (!target.__m5.playing.some((entry) => entry.id === id))
            target.__m5.playing.push({ id, at: performance.now() });
        });
      }
      return play.call(this);
    };
    HTMLMediaElement.prototype.pause = function () {
      const id = target.__m5.audio.indexOf(this);
      if (id >= 0 && !this.paused)
        target.__m5.paused.push({ id, at: performance.now() });
      return pause.call(this);
    };
    document.addEventListener(
      "keydown",
      (event) => {
        if (
          event.code === "Space" &&
          (event.target as Element)?.getAttribute("aria-label") ===
            "Hold to talk" &&
          !event.repeat
        )
          target.__m5.presses.push(performance.now());
      },
      true,
    );
  });
}
async function setup(page: Page) {
  await instrument(page);
  await page.route("**/api/voice/transcribe?**", (route) =>
    route.fulfill({
      json: {
        protocolVersion: "voice.v1",
        transcript: QUESTION,
        languageCode: "en-IN",
        provider: "sarvam",
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Language", { exact: true }).selectOption("en");
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/lesson-turns") && r.request().method() === "POST",
  );
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill("Explain TCP congestion control");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const body = await (await response).json();
  return {
    id: body.session.id as string,
    turnId: body.turn.turnId as string,
    epoch: body.turn.epoch as number,
  };
}
async function beginHold(page: Page) {
  const talk = page.getByRole("button", { name: "Hold to talk", exact: true });
  await expect(talk).toBeEnabled();
  await talk.focus();
  const interrupt = page.waitForResponse(
    (r) => /\/interrupt$/.test(r.url()) && r.request().method() === "POST",
    { timeout: 10000 },
  );
  await page.keyboard.down("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Recording");
  const response = await interrupt;
  expect(response.ok()).toBe(true);
  return (await response.json()) as Session;
}
async function finishHold(page: Page) {
  const next = page.waitForResponse(
    (r) =>
      r.url().endsWith("/lesson-turns") &&
      r.request().postDataJSON()?.question === QUESTION,
  );
  await page.waitForTimeout(350);
  await page.keyboard.up("Space");
  const response = await next;
  expect(response.ok()).toBe(true);
  return await response.json();
}
async function finishCurrentClip(page: Page) {
  await page.evaluate(() => {
    const audio = (
      window as typeof window & { __m5: MediaProbe }
    ).__m5.audio.at(-1);
    if (audio && Number.isFinite(audio.duration))
      audio.currentTime = Math.max(0, audio.duration - 0.05);
  });
}
test.beforeEach(async ({ request }) => {
  await controls(request);
});
test.afterEach(async ({ request }) => {
  await controls(request);
});

test("TCP tutor accepts a mid-stroke doubt, preserves objects, and resumes its original lesson", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const original = await setup(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(1);
  await expect(page.getByLabel("Session state")).toHaveAttribute(
    "data-session-state",
    "TEACHING",
  );
  await expect
    .poll(() => page.locator("[data-object-id]").count())
    .toBeGreaterThan(0);
  const ids = await page
    .locator("[data-object-id]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-object-id")!),
    );
  const progressing = await page
    .locator("[data-draw-progress]")
    .evaluateAll((elements) =>
      elements.some((element) => {
        const progress = Number(element.getAttribute("data-draw-progress"));
        return progress > 0 && progress < 1;
      }),
    );
  expect(progressing).toBe(true);
  const oldManifest = await page.request
    .get(`${API}/api/v1/sessions/${original.id}/turns/${original.turnId}`)
    .then((response) => response.json());
  const unheardNarration = oldManifest.segments[0].narration;
  const interrupted = await beginHold(page);
  await expect(page.getByLabel("Session state")).toHaveAttribute(
    "data-session-state",
    "LISTENING",
  );
  expect(interrupted.epoch).toBeGreaterThan(original.epoch);
  expect(interrupted.activeTurnId).toBeNull();
  expect(interrupted.resumeAvailable).toBe(true);
  expect(
    interrupted.messages.some((message) => message.text === unheardNarration),
  ).toBe(false);
  expect(interrupted.board.objects.map((object) => object.id)).toEqual(
    expect.arrayContaining(ids),
  );
  const lag = await page.evaluate(() => {
    const data = (window as typeof window & { __m5: MediaProbe }).__m5;
    return data.paused.at(-1)!.at - data.presses.at(-1)!;
  });
  expect(lag).toBeGreaterThanOrEqual(0);
  expect(lag).toBeLessThanOrEqual(150);
  console.log(`M5 TCP push-to-talk local stop latency: ${lag.toFixed(3)} ms`);
  await expect
    .poll(() =>
      page
        .locator("[data-draw-progress]")
        .evaluateAll((elements) =>
          elements.every(
            (element) =>
              Number(element.getAttribute("data-draw-progress")) === 1,
          ),
        ),
    )
    .toBe(true);
  const answer = await finishHold(page);
  expect(answer.turn.turnId).not.toBe(original.turnId);
  await expect(page.getByLabel("Current narration")).toContainText(
    /ACK|acknowledg/i,
  );
  await expect(page.getByLabel("Current narration")).toContainText(/RTT/i);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(2);
  await finishCurrentClip(page);
  await expect
    .poll(async () => (await canonical(page, original.id)).activeTurnId)
    .toBeNull();
  await expect(
    page.getByRole("button", { name: "Resume lesson", exact: true }),
  ).toBeEnabled();
  const resumeResponse = page.waitForResponse(
    (r) => /\/resume$/.test(r.url()) && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Resume lesson", exact: true })
    .click();
  const resumed = await (await resumeResponse).json();
  expect(resumed.turn.turnId).not.toBe(answer.turn.turnId);
  expect(resumed.turn.turnId).not.toBe(original.turnId);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(3);
  await finishCurrentClip(page);
  await page
    .locator("summary")
    .filter({ hasText: /^Session settings$/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Save preferences", exact: true }),
  ).toBeEnabled();
  const final = await canonical(page, original.id);
  expect(final.board.objects.map((object) => object.id)).toEqual(
    expect.arrayContaining(ids),
  );
  expect(
    final.messages.some((message) => /acknowledg|ACK/i.test(message.text)),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("duplicate capture callbacks submit once; later voice/text doubts and resume remain independent", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const start = MediaRecorder.prototype.start;
    MediaRecorder.prototype.start = function (timeslice?: number) {
      const stopped = this.onstop;
      if (stopped)
        this.onstop = function (event) {
          stopped.call(this, event);
          stopped.call(this, event);
        };
      return start.call(this, timeslice);
    };
  });
  let transcriptions = 0;
  const questions: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/voice/transcribe")) transcriptions++;
    if (
      request.url().endsWith("/lesson-turns") &&
      request.method() === "POST" &&
      request.postDataJSON()?.question === QUESTION
    )
      questions.push(request.postDataJSON().requestId);
  });
  const original = await setup(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(1);
  const turns = new Set<string>();
  for (let index = 1; index <= 2; index++) {
    if (index === 1) await beginHold(page);
    else {
      // No active clip remains: local capture needs no server interruption RPC.
      await page
        .getByRole("button", { name: "Hold to talk", exact: true })
        .focus();
      await page.keyboard.down("Space");
      await expect(
        page.getByLabel("Voice input").getByRole("status"),
      ).toContainText("Recording");
    }
    const answer = await finishHold(page);
    turns.add(answer.turn.turnId);
    await expect(page.getByLabel("Current narration")).toContainText(
      /ACK|acknowledg/i,
    );
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as typeof window & { __m5: MediaProbe }).__m5.playing
              .length,
        ),
      )
      .toBe(index + 1);
    await finishCurrentClip(page);
    await expect
      .poll(async () => (await canonical(page, original.id)).activeTurnId)
      .toBeNull();
    expect(questions).toHaveLength(index);
    expect(transcriptions).toBe(index);
  }
  expect(turns.size).toBe(2);
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill(QUESTION);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByLabel("Current narration")).toContainText(
    /ACK|acknowledg/i,
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(4);
  await finishCurrentClip(page);
  await expect
    .poll(async () => (await canonical(page, original.id)).activeTurnId)
    .toBeNull();
  expect(new Set(questions).size).toBe(3);
  expect(questions).toHaveLength(3);
  await page
    .getByRole("button", { name: "Resume lesson", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(5);
  expect(questions).toHaveLength(3);
});

test("push-to-talk cancels LLM work before first audio and discards a late old turn response", async ({
  page,
  request,
}) => {
  test.setTimeout(60000);
  await controls(request, 3, 0);
  let release!: () => void;
  let held = false;
  await page.route("**/api/v1/sessions/*/turns/*", async (route) => {
    if (route.request().method() !== "GET" || held) return route.continue();
    held = true;
    const response = await route.fetch();
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route.fulfill({ response }).catch(() => {});
  });
  const original = await setup(page);
  await expect.poll(() => held).toBe(true);
  const interrupted = await beginHold(page);
  expect(interrupted.board.objects).toHaveLength(0);
  expect(interrupted.epoch).toBeGreaterThan(original.epoch);
  await controls(request);
  const answer = await finishHold(page);
  release();
  await expect(page.getByLabel("Current narration")).toContainText(
    /ACK|acknowledg/i,
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(1);
  const state = await canonical(page, original.id);
  expect(state.currentTurnId ?? state.activeTurnId).not.toBe(original.turnId);
  expect(answer.turn.turnId).not.toBe(original.turnId);
  await finishCurrentClip(page);
});

test("push-to-talk aborts delayed TTS and old synthesis cannot restart after the doubt", async ({
  page,
  request,
}) => {
  test.setTimeout(60000);
  await controls(request, 0, 3);
  const oldTts = page.waitForRequest((r) =>
    r.url().endsWith("/api/voice/synthesize"),
  );
  const original = await setup(page);
  const oldRequest = await oldTts;
  expect(oldRequest.postDataJSON().playbackScope.turnId).toBe(original.turnId);
  const interrupted = await beginHold(page);
  expect(interrupted.board.objects).toHaveLength(0);
  await controls(request);
  await finishHold(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(1);
  await page.waitForTimeout(3200);
  expect(
    await page.evaluate(
      () => (window as typeof window & { __m5: MediaProbe }).__m5.audio.length,
    ),
  ).toBe(1);
  await expect(page.getByLabel("Current narration")).toContainText(
    /ACK|acknowledg/i,
  );
  await finishCurrentClip(page);
});

test("repeated microphone keydown deduplicates interruption and rejects a cancelled stale transcript", async ({
  page,
}) => {
  test.setTimeout(60000);
  let release!: () => void,
    transcriptions = 0,
    interruptions = 0;
  page.on("request", (request) => {
    if (/\/interrupt$/.test(request.url())) interruptions++;
  });
  // Replace setup's regular authored transcript with a controllably late response.
  const original = await setup(page);
  await page.unroute("**/api/voice/transcribe?**");
  await page.route("**/api/voice/transcribe?**", async (route) => {
    const ordinal = ++transcriptions;
    if (ordinal === 1)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    await route
      .fulfill({
        json: {
          protocolVersion: "voice.v1",
          transcript: ordinal === 1 ? "stale cancelled question" : QUESTION,
          languageCode: "en-IN",
          provider: "sarvam",
        },
      })
      .catch(() => {});
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { __m5: MediaProbe }).__m5.playing.length,
      ),
    )
    .toBe(1);
  await beginHold(page);
  await page.keyboard.down("Space");
  await page.waitForTimeout(350);
  await page.keyboard.up("Space");
  await expect.poll(() => transcriptions).toBe(1);
  expect(interruptions).toBe(1);
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  const talk = page.getByRole("button", { name: "Hold to talk", exact: true });
  await talk.focus();
  await page.keyboard.down("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Recording");
  await page.waitForTimeout(350);
  await page.keyboard.up("Space");
  await expect.poll(() => transcriptions).toBe(2);
  release();
  const input = page.getByRole("textbox", { name: "Question or check answer" });
  await expect
    .poll(
      async () =>
        (await input.inputValue()) === QUESTION ||
        (await canonical(page, original.id)).messages.some(
          (message) => message.text === QUESTION,
        ),
    )
    .toBe(true);
  if (
    (await input.inputValue()) === QUESTION &&
    (await page.getByRole("button", { name: "Ask", exact: true }).isEnabled())
  )
    await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect
    .poll(async () =>
      (await canonical(page, original.id)).messages.some(
        (message) => message.text === QUESTION,
      ),
    )
    .toBe(true);
  expect(
    (await canonical(page, original.id)).messages.some((message) =>
      message.text.includes("stale cancelled"),
    ),
  ).toBe(false);
});
