import { isCreateCommand } from "../board/schema";
import type { Speech } from "../voice/speech";
import { timingFixturePlan } from "./circle-fixture";
import { timelineSchema } from "./timeline";

/** Authored silent clock fixture. These are prescribed test timestamps, not speech estimates. */
export function syntheticCircleSpeech(): Speech {
  const narration = timingFixturePlan.narration;
  const boundaries = [
    0,
    narration.indexOf("The center"),
    narration.indexOf("The radius"),
    narration.indexOf("Observe"),
  ];
  const starts = [0.25, 1.25, 2.25, 3.25];
  const characters = Array.from(narration);
  const times = characters.map((_, index) => {
    const clause = boundaries.findLastIndex((boundary) => index >= boundary);
    return starts[clause];
  });
  const timeline = timelineSchema.parse({
    protocolVersion: "timeline.v1",
    durationSeconds: 3.75,
    events: timingFixturePlan.operations.map((command, operationIndex) => ({
      actionId: command.commandId,
      objectId: isCreateCommand(command)
        ? command.id
        : command.type === "clear_board"
          ? null
          : command.objectId,
      operationIndex,
      startTimeSeconds: starts[Math.min(operationIndex, 3)],
      durationSeconds: isCreateCommand(command)
        ? (command.durationMs ?? 700) / 1000
        : 0,
      command,
    })),
  });
  // MPEG-1 Layer III silent frames, 128 kb/s at 44.1 kHz. Created in memory only.
  const frame = new Uint8Array(417);
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  const audio = new Uint8Array(frame.length * 160);
  for (let i = 0; i < 160; i++) audio.set(frame, i * frame.length);
  let binary = "";
  for (const byte of audio) binary += String.fromCharCode(byte);
  return {
    protocolVersion: "synthesis.v1",
    mimeType: "audio/mpeg",
    provider: "elevenlabs",
    audio_base64: btoa(binary),
    alignment: {
      characters,
      character_start_times_seconds: times,
      character_end_times_seconds: times.map((time) => time + 0.5),
    },
    normalized_alignment: null,
    timeline,
  };
}
