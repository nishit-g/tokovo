import { expect, it } from "vitest";
import { VoiceTrackBuilder } from "./voice-track.js";
import { VoiceEpisodeTrackBuilder } from "./episode-integration.js";

it("uses milliseconds consistently across voice authoring entry points", () => {
  const voice = new VoiceTrackBuilder(30, {
    audioUrl: "/voice.wav",
    manifest: {
      scriptId: "script",
      audioFile: "/voice.wav",
      durationMs: 1000,
      generatedAt: "2026-01-01T00:00:00Z",
      provider: "test",
      model: "test",
      contentHash: "test",
      segments: [
        {
          id: "line",
          index: 0,
          text: "Hello",
          speaker: "speaker",
          startMs: 0,
          endMs: 1000,
          durationMs: 1000,
        },
      ],
    },
  });
  voice.at("500ms").play("line");
  expect(voice.getEvents()[0].at).toBe(15);
  const episode = new VoiceEpisodeTrackBuilder(30, {
    id: "script",
    manifestPath: "/voice.json",
    audioPath: "/voice.wav",
    durationMs: 1000,
    segments: {
      line: { id: "line", speaker: "speaker", startMs: 0, endMs: 1000 },
    },
    start: () => 0,
    end: () => 30,
    duration: () => 30,
  });
  episode.at("500ms").play("line");
  expect(episode.schedule[0].at).toBe(15);
});
