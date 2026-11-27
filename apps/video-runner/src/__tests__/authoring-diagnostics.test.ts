import { describe, expect, it } from "vitest";
import {
  actor,
  defineEpisode,
  type AuthoredEpisode,
  type ScheduleEntry,
} from "@tokovo/episodes";
import {
  diagnoseEpisode,
  explainEpisodeFrame,
  formatFrameExplanation,
  selectPreviewRange,
} from "../authoring-diagnostics.js";
import { getSharedVideoRunnerRuntime } from "../runtime.js";
import { getEpisodeRenderData } from "../render-data.js";

const episodeId = "after-hours-1";

describe("authoring previews and frame explanations", () => {
  it("keeps source timing, complete state, and deterministic IR when capturing source links", async () => {
    const episode = getSharedVideoRunnerRuntime().episodeRegistry.get(
      episodeId,
    ) as AuthoredEpisode;
    const original = episode.build();
    const before = await getEpisodeRenderData(episodeId);
    const diagnosed = diagnoseEpisode(episodeId);
    expect(diagnosed.ir).toEqual(original);
    expect(episode.build()).toEqual(original);
    expect(episode.inspect().every((entry) => entry.source === undefined)).toBe(
      true,
    );
    expect((await getEpisodeRenderData(episodeId)).sourceSignature).toBe(
      before.sourceSignature,
    );
    expect(
      selectPreviewRange(diagnosed.schedule, original.durationInFrames, {
        scene: "evidence",
      }),
    ).toEqual([251, 410]);
    expect(
      selectPreviewRange(diagnosed.schedule, original.durationInFrames, {
        from: "briefing/briefing-message-2",
        to: "evidence/evidence-message-1",
      }),
    ).toEqual([65, 350]);
    expect(
      selectPreviewRange(diagnosed.schedule, original.durationInFrames, {
        from: "briefing/briefing-message-2",
      }),
    ).toEqual([65, 250]);
    expect(before.prepared.events.some((event) => event.at === 0)).toBe(true);
    expect(
      diagnosed.schedule.find((entry) => entry.kind === "camera")?.source?.file,
    ).toMatch(/after-hours\.[jt]s$/);
  });

  it("rejects ambiguous, reversed, unknown, mixed and empty selections", () => {
    const schedule: ScheduleEntry[] = [
      {
        scene: "one",
        action: "scene",
        kind: "scene",
        start: 0,
        end: 20,
        timing: "auto",
      },
      {
        scene: "one",
        action: "first",
        kind: "action",
        start: 0,
        end: 10,
        timing: "auto",
      },
      {
        scene: "one",
        action: "last",
        kind: "action",
        start: 10,
        end: 20,
        timing: "auto",
      },
      {
        scene: "one",
        action: "empty",
        kind: "action",
        start: 20,
        end: 20,
        timing: "auto",
      },
    ];
    expect(() => selectPreviewRange(schedule, 20, {})).toThrow("Choose");
    expect(() =>
      selectPreviewRange(schedule, 20, { scene: "one", to: "one/last" }),
    ).toThrow("Choose");
    expect(() =>
      selectPreviewRange(schedule, 20, { from: "one/last", to: "one/first" }),
    ).toThrow("reversed");
    expect(() =>
      selectPreviewRange(schedule, 20, { from: "one/empty" }),
    ).toThrow("no renderable frames");
    expect(() =>
      selectPreviewRange(schedule, 20, { scene: "missing" }),
    ).toThrow("Unknown");
    expect(() =>
      selectPreviewRange([...schedule, schedule[1]], 20, { from: "one/first" }),
    ).toThrow("Ambiguous");
    expect(selectPreviewRange(schedule, 15, { scene: "one" })).toEqual([0, 14]);
  });

  it("traces messages, camera, typing and generated sounds to author calls, including prior scenes", async () => {
    const focused = await explainEpisodeFrame({ episodeId, frame: 365 });
    expect(focused.camera.shotId).toBe("evidence-focus-evidence-message-0");
    expect(focused.camera.source?.file).toMatch(/after-hours\.[jt]s$/);
    expect(
      focused.entities.some(
        (entity) => entity.subject.entityId === "briefing-message-2",
      ),
    ).toBe(true);
    const evidence = focused.entities.find(
      (entity) => entity.subject.entityId === "evidence-message-0",
    );
    expect(evidence?.relatedEvents[0].source?.file).toMatch(
      /after-hours\.[jt]s$/,
    );
    expect(formatFrameExplanation(focused)).toContain("](<");
    const typing = await explainEpisodeFrame({ episodeId, frame: 100 });
    const keyboard = typing.devices.find(
      (device) => device.deviceId === "personal",
    )?.keyboard;
    expect(keyboard?.surface.visible).toBe(true);
    expect(keyboard?.displayDraft.length).toBeGreaterThan(0);
    expect(keyboard?.source?.file).toMatch(/after-hours\.[jt]s$/);
    const sent = await explainEpisodeFrame({ episodeId, frame: 197 });
    expect(
      sent.audio.activeSounds.find((sound) => sound.startFrame === 197)?.cause
        ?.source?.file,
    ).toMatch(/after-hours\.[jt]s$/);
    expect(await explainEpisodeFrame({ episodeId, frame: 365 })).toEqual(
      focused,
    );
  });

  it("excludes messages that have scrolled outside the app thread", async () => {
    const crowded = defineEpisode(
      {
        id: "inspection-scroll-proof",
        title: "Inspection scroll proof",
        pacing: { typing: false, hold: 0, settle: 0 },
      },
      (story) => {
        const phone = story.phone("phone", { app: "app_imessage" });
        const dm = phone
          .app("imessage")
          .chat({
            with: actor("contact", { name: "Contact" }),
            as: actor("author", { name: "Author" }),
          });
        story.scene("crowded", (scene) => {
          scene.conversation(dm, (chat) => {
            for (let index = 0; index < 35; index++)
              chat.receive(
                "contact",
                `Message ${index} with enough words to fill the screen.`,
                { id: `message-${index}` },
              );
          });
          scene.frame(phone, { duration: "1s" });
        });
      },
    );
    getSharedVideoRunnerRuntime().episodeRegistry.register(crowded);
    const report = await explainEpisodeFrame({
      episodeId: crowded.meta.id,
      frame: 15,
    });
    const ids = report.entities.map((entity) => entity.subject.entityId);
    expect(ids).toContain("message-34");
    expect(ids).not.toContain("message-0");
    expect(ids.length).toBeLessThan(35);
  });

  it("traces seeded history and rejects frames and plans outside the episode", async () => {
    const report = await explainEpisodeFrame({
      episodeId: "after-hours-2",
      frame: 60,
    });
    const history = report.entities.find(
      (entity) => entity.subject.entityId === "previous-0",
    );
    expect(history?.relatedEvents).toEqual([]);
    expect(history?.seedSource?.file).toMatch(/after-hours\.[jt]s$/);
    await expect(explainEpisodeFrame({ episodeId, frame: -1 })).rejects.toThrow(
      "outside",
    );
    await expect(
      explainEpisodeFrame({ episodeId, frame: 672 }),
    ).rejects.toThrow("outside");
    await expect(
      explainEpisodeFrame({ episodeId, frame: 1.2 }),
    ).rejects.toThrow("outside");
    await expect(
      explainEpisodeFrame({ episodeId, frame: 0, cameraPlanId: "missing" }),
    ).rejects.toThrow("Unknown camera plan");
    await expect(
      explainEpisodeFrame({ episodeId, frame: 0, outputId: "missing" }),
    ).rejects.toThrow("Unknown camera output");
  });
});
