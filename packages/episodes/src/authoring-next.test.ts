import { expect, it } from "vitest";
import { prepareTrackEpisode } from "@tokovo/compiler";
import { createAppViewportFrame, type ChatLayoutState } from "@tokovo/core";
import { prepareInputProgram } from "@tokovo/device-keyboard";
import { IMessagePlugin } from "@tokovo/apps-imessage/plugin";
import { InstagramPlugin } from "@tokovo/apps-instagram/plugin";
import { LinkedInPlugin } from "@tokovo/apps-linkedin/plugin";
import { SnapchatPlugin } from "@tokovo/apps-snapchat/plugin";
import { actor, defineEpisode } from "./authoring.js";
import { formatSchedule } from "./format-schedule.js";
import { afterHoursEpisodes, createAfterHoursEpisode } from "./stories/after-hours.js";

const me = actor("me", { name: "Producer" });
const contact = actor("contact", { name: "Contact" });
const plugins = { instagram: InstagramPlugin, linkedin: LinkedInPlugin, snapchat: SnapchatPlugin };

it.each([24, 30, 60])(
  "types and corrects Unicode iMessage input with exact phase timing at %ifps",
  (fps) => {
    const episode = defineEpisode({ id: "input-proof", title: "Input", fps }, (story) => {
      const dm = story
        .phone("phone", { app: "app_imessage" })
        .app("imessage")
        .chat({ with: contact, as: me });
      story.scene("reply", (scene) =>
        scene.conversation(dm, (chat) =>
          chat.send("Go 👍🏽!", {
            id: "corrected",
            typing: { duration: "2s", correction: { typed: "No 👍🏽!", replace: "No", with: "Go" } },
            hold: "1s",
          }),
        ),
      );
    });
    const ir = episode.build();
    const session = ir.inputSessions![0]!;
    expect(session).toMatchObject({
      appInstanceId: "phone:app_imessage",
      fieldId: "composer",
      startFrame: 0,
      submitAtFrame: fps * 2,
      expectedFinalValue: "Go 👍🏽!",
    });
    const program = prepareInputProgram(ir.inputSessions!.map((input) => ({ ...input, fps })));
    expect(program.sessions[0]!.operations.map((op) => op.type)).toContain("replaceRange");
    const entry = episode.inspect().find((entry) => entry.action === "corrected")!;
    expect(entry.breakdown).toEqual({
      typing: fps * 2,
      waiting: 0,
      settling: Math.round(fps * 0.3),
      reading: fps,
    });
    expect(Object.values(entry.breakdown!).reduce((sum, value) => sum + value, 0)).toBe(
      entry.end - entry.start,
    );
    expect(formatSchedule([entry], fps)).toContain("Typing: duration override");
    expect(() =>
      prepareTrackEpisode(ir, [IMessagePlugin], { validate: true, log: false }),
    ).not.toThrow();
  },
);

it.each(Object.keys(plugins) as (keyof typeof plugins)[])(
  "projects saved %s message geometry after scrolling and independent seeks",
  (app) => {
    const plugin = plugins[app];
    const episode = defineEpisode({ id: `geometry-${app}`, title: "Geometry" }, (story) => {
      const dm = story
        .phone("phone", { app: `app_${app}` })
        .app(app)
        .chat({ with: contact, as: me });
      story.scene("messages", (scene) =>
        scene.conversation(dm, (chat) => {
          for (let index = 0; index < 12; index++)
            chat.receive(
              contact,
              `Message ${index}: This wraps onto several lines to exercise scroll geometry.`,
              { id: `message-${index}` },
            );
        }),
      );
    });
    const ir = episode.build();
    if (app === "linkedin") {
      const messages = ir.events.filter(event => event.kind === "APP" && event.type === "DM_SEND");
      expect(messages).toHaveLength(12);
      for (const event of messages) expect(event.payload).toMatchObject({ createdAt: event.at });
    }
    const prepared = prepareTrackEpisode(ir, [plugin], { validate: true, log: false });
    const world = structuredClone(prepared.initialWorld);
    for (const event of prepared.events) if (event.kind === "APP") plugin.reducer(world, event);
    const context = {
      world,
      t: ir.durationInFrames,
      activeDeviceId: "phone",
      activeAppId: plugin.id,
      platform: "ios" as const,
      viewKind: "CHAT" as const,
      viewportWidth: 393,
      viewportHeight: 650,
      appViewport: createAppViewportFrame({
        width: 393,
        height: 650,
        interactiveInsets: { top: 47, bottom: 34 },
      }),
      layoutCache: undefined,
    };
    const strategy = plugin.layouts!.find((strategy) => strategy.viewKind === "CHAT")!;
    const layout = strategy.computeLayout(context) as ChatLayoutState;
    expect(layout.scrollY).toBeGreaterThan(0);
    expect(strategy.computeLayout(context)).toEqual(layout);
    const subjects = plugin.cinematicSubjects!.project(world, layout, "phone");
    const entities = subjects.filter((subject) => subject.ref.kind === "entity");
    expect(entities).toHaveLength(12);
    const saved = entities.find(
      (subject) => subject.ref.kind === "entity" && subject.ref.entityId === "message-10",
    )!;
    const latest = entities.find(
      (subject) => subject.ref.kind === "entity" && subject.ref.entityId === "message-11",
    )!;
    expect(saved.rect).toEqual(layout.messageLayouts["message-10"]!.rect);
    expect(saved.rect.y).toBeLessThan(latest.rect.y);
    expect(latest.rect.y + latest.rect.height).toBeLessThanOrEqual(650 - 34);
  },
);

it("reuses cast and seeded continuity for three episodes, and moves later scenes when dialogue changes", () => {
  for (const params of afterHoursEpisodes) {
    const episode = createAfterHoursEpisode(params);
    const ir = episode.build();
    expect(episode.build()).toEqual(ir);
    expect(ir.devices.map((device) => device.id)).toEqual(["personal", "work"]);
    expect(
      ir.appSnapshots.find((snapshot) => snapshot.appId === "app_imessage")!.snapshot,
    ).toMatchObject({ conversations: [{ messages: params.history.map((text) => ({ text })) }] });
    expect(() =>
      prepareTrackEpisode(ir, [IMessagePlugin, plugins[params.app]], {
        validate: true,
        log: false,
      }),
    ).not.toThrow();
    const changed = createAfterHoursEpisode({
      ...params,
      response: `${params.response} Please wait while I verify every detail of the source material.`,
    }).build();
    const marker = (input: typeof ir) =>
      input.markers.find((marker) => marker.id === "evidence")!.frame;
    expect(marker(changed)).toBeGreaterThan(marker(ir));
  }
});

it("reserves and explains camera, caption, and detailed audio tails before the next scene", () => {
  const episode = defineEpisode({ id: "tails", title: "Tails" }, (story) => {
    const phone = story.phone("phone");
    story.scene("opening", (scene) => {
      scene.frame(phone, { duration: "2s" });
      scene.caption("Opening", { duration: "3s" });
      scene.audio((track) => track.at("2s").fadeOut({ duration: "2s" }));
    });
    story.scene("next", (scene) => scene.wait("1s"));
  });
  const ir = episode.build();
  expect(ir.markers.find((marker) => marker.id === "next")!.frame).toBe(120);
  const schedule = episode.inspect();
  expect(schedule.find((entry) => entry.kind === "audio")).toMatchObject({ start: 60, end: 120 });
  expect(
    schedule.filter((entry) => ["camera", "caption", "audio"].includes(entry.kind ?? "")),
  ).toHaveLength(3);
  expect(formatSchedule(schedule, 30)).toContain("reserves the scene tail");
});

it("names conflicting shots and gives an actionable boundary", () => {
  const episode = defineEpisode({ id: "conflict", title: "Conflict" }, (story) => {
    const phone = story.phone("phone");
    story.scene("opening", (scene) => {
      scene.frame(phone, { duration: "2s" });
      scene.frame(phone, { at: "1s", duration: "2s" });
    });
  });
  expect(() => episode.build()).toThrow(/opening\/phones-1.*opening\/phones-0.*frame 60/);
});

it.each(["instagram", "linkedin"] as const)(
  "keeps %s system chrome readable across bootstrap and theme changes",
  (app) => {
    const plugin = plugins[app];
    for (const mode of ["light", "dark", "storybook"] as const) {
      const episode = defineEpisode({ id: `chrome-${app}`, title: "Chrome" }, (story) => {
        const view = story.phone("phone", { app: `app_${app}` }).app(app);
        view.chat({ id: "dm", with: contact, as: me });
        view.view(
          app === "instagram"
            ? { screen: "thread", threadId: "dm", themeMode: mode }
            : { screen: "thread", activeThreadId: "dm", themeMode: mode },
        );
      });
      const world = prepareTrackEpisode(episode.build(), [plugin], {
        validate: true,
        log: false,
      }).initialWorld;
      const state = world.appInstances[`phone:app_${app}`] as { statusBarTheme: string };
      expect(state.statusBarTheme).toBe(mode === "dark" ? "dark" : "light");
      plugin.reducer(world, {
        kind: "APP",
        appId: plugin.id,
        deviceId: "phone",
        type: app === "instagram" ? "INSTAGRAM_SET_THEME_MODE" : "LINKEDIN_SET_THEME_MODE",
        at: 1,
        payload: { mode: "dark" },
      });
      expect(state.statusBarTheme).toBe("dark");
      plugin.reducer(world, {
        kind: "APP",
        appId: plugin.id,
        deviceId: "phone",
        type: app === "instagram" ? "INSTAGRAM_SET_THEME_MODE" : "LINKEDIN_SET_THEME_MODE",
        at: 2,
        payload: { mode: "light" },
      });
      expect(state.statusBarTheme).toBe("light");
    }
  },
);
