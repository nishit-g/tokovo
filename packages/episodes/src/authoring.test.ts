import { createEpisodeRegistryForProfiles } from "./runtime-bootstrap.js";
import { describe, expect, it } from "vitest";
import { prepareInputProgram } from "@tokovo/device-keyboard";
import { actor, defineEpisode, type Phone } from "./authoring.js";
import { createEpisodeBuilder } from "./code-first-episode.js";

const contact = actor("contact", { name: "Contact" });
function demo(fps = 30) {
  return defineEpisode({ id: "automatic-story", title: "Automatic story", fps }, (story) => {
    const whatsapp = story
      .phone("phone")
      .app("whatsapp")
      .seed({
        conversations: [{ id: "dm", name: "Contact", avatar: "", unreadCount: 0 }],
      })
      .view({ screen: "chat", conversationId: "dm" });
    story.scene("hello", (scene) =>
      scene.conversation(whatsapp.chat("dm"), (chat) => {
        const received = chat.receive(contact, "Are you coming?");
        chat.reply("On my way.", received);
      }),
    );
    story.scene("outro", (scene) => scene.wait("1s"));
  });
}

describe("unified episode authoring", () => {
  it.each([24, 30, 60])(
    "resolves automatic typing, sequential scenes, duration and metadata at %ifps",
    (fps) => {
      const definition = demo(fps);
      const ir = definition.build();
      expect(definition.config.durationInFrames).toBe(ir.durationInFrames);
      expect(definition.config.apps).toEqual(["app_whatsapp"]);
      expect(ir.inputSessions).toHaveLength(1);
      const program = prepareInputProgram(
        ir.inputSessions!.map((session) => ({ ...session, fps })),
      );
      expect(program.sessions[0].operations.some((operation) => operation.type === "submit")).toBe(
        true,
      );
      const messages = ir.events.filter((event) => event.kind === "APP");
      expect(messages[1].at).toBeGreaterThan(messages[0].at);
      expect(ir.markers.find((marker) => marker.id === "outro")!.frame).toBeGreaterThan(
        messages[1].at,
      );
      expect(definition.build()).toEqual(ir);
    },
  );

  it("joins parallel branches and keeps pins exact", () => {
    const ir = defineEpisode(
      {
        id: "parallel-story",
        title: "Parallel",
        pacing: { settle: 0, hold: 0, typing: false },
      },
      (story) => {
        story.scene("parallel", (scene) => {
          scene.parallel(
            (a) => a.wait("2s"),
            (b) => b.wait("5s"),
          );
          expect(scene.now).toBe(150);
          scene.conversation(
            { app: "whatsapp", deviceId: "phone", conversationId: "dm" },
            (chat) => {
              const message = chat.send("Pinned", { at: "6s", hold: "1s" });
              expect(message.visible.frame).toBe(180);
              expect(message.end.frame).toBe(210);
            },
          );
        });
      },
    ).build();
    expect(ir.durationInFrames).toBe(210);
  });

  it("fails impossible submit pins and fixed durations", () => {
    const invalid = defineEpisode({ id: "invalid-pin", title: "Invalid" }, (story) => {
      story.phone("phone");
      story.scene("scene", (scene) =>
        scene.conversation({ app: "whatsapp", deviceId: "phone", conversationId: "dm" }, (chat) => {
          chat.send("This cannot be typed instantly", { submitAt: 0 });
        }),
      );
    });
    expect(() => invalid.build()).toThrow(/submit pin/);
    expect(() =>
      defineEpisode({ id: "short", title: "Short", duration: "1s" }, (story) => {
        story.scene("long", (scene) => scene.wait("2s"));
      }).build(),
    ).toThrow(/fixed duration/);
  });

  it("scopes convenience navigation and timed actions identically", () => {
    const ir = createEpisodeBuilder("offset", { fps: 30, duration: "10s" })
      .scene(
        "later",
        (scene) =>
          scene.whatsapp("phone", "dm", (track) => {
            track.openChatList("1s");
            track.at("1s").send("Hello");
          }),
        { at: "5s" },
      )
      .build();
    expect(ir.events.filter((event) => event.kind === "APP").map((event) => event.at)).toEqual([
      180, 180,
    ]);
  });

  it.each(["reply", "send", "receive"] as const)(
    "rejects cross-conversation handles through %s",
    (method) => {
      const story = createEpisodeBuilder("ownership", {
        fps: 30,
        duration: "auto",
        pacing: { typing: false },
      });
      expect(() =>
        story.scene("scene", (scene) => {
          scene.conversation(
            { app: "whatsapp", deviceId: "phone", conversationId: "first" },
            (first) => {
              const message = first.receive(contact, "Hello");
              scene.conversation(
                { app: "whatsapp", deviceId: "phone", conversationId: "second" },
                (second) => {
                  if (method === "reply") second.reply("Wrong thread", message);
                  else if (method === "send") second.send("Wrong thread", { replyTo: message });
                  else second.receive(contact, "Wrong thread", { replyTo: message });
                },
              );
            },
          );
        }),
      ).toThrow(/Cannot use a message handle/);
    },
  );

  it.each(["instagram", "linkedin", "snapchat"] as const)(
    "rejects unsupported quoted replies on %s",
    (app) => {
      expect(() =>
        defineEpisode({ id: "unsupported-reply", title: "Unsupported reply" }, (story) => {
          story.scene("chat", (scene) =>
            scene.conversation(
              { app, deviceId: "phone", conversationId: "dm", currentActor: contact },
              (chat) => chat.reply("Reply", chat.receive(contact, "Original")),
            ),
          );
        }).build(),
      ).toThrow(/Quoted message replies are not supported/);
    },
  );
});

it("connects camera, captions, and inspection to the same action references", () => {
  const episode = defineEpisode({ id: "directed", title: "Directed" }, (story) => {
    story.phone("phone");
    story.scene("reveal", (scene) =>
      scene.conversation({ app: "whatsapp", deviceId: "phone", conversationId: "dm" }, (chat) => {
        const message = chat.receive(contact, "Look at this.");
        scene.frame(message);
        scene.caption("The reveal", {
          at: message.visible,
          duration: "2s",
        });
      }),
    );
  });
  const ir = episode.build();
  expect(ir.durationInFrames).toBe(60);
  expect(ir.cinematics?.cameraPlans[0].shots).toHaveLength(1);
  const rig = ir.cinematics?.cameraPlans[0].rigs.find((rig) => rig.id.startsWith("reveal-focus"));
  expect(rig?.composer?.maxScale).toBe(2);
  expect(rig?.framingGuard?.subject).toMatchObject({ kind: "device", deviceId: "phone" });
  expect(rig?.travel).toMatchObject({ mode: "stabilized", mount: { subject: { kind: "entity" } } });
  expect(episode.inspect().find((entry) => entry.action !== "scene")).toMatchObject({
    scene: "reveal",
    start: 0,
    visible: 0,
    timing: "auto",
  });
});

it("rebuilds every migrated catalog episode deterministically", () => {
  const episodes = createEpisodeRegistryForProfiles(["showcase"]).all();
  expect(episodes.length).toBeGreaterThan(0);
  for (const episode of episodes) {
    const first = episode.build();
    expect(episode.build(), episode.meta.id).toEqual(first);
    expect(episode.config.durationInFrames, episode.meta.id).toBe(first.durationInFrames);
  }
});

it("frames phone groups and preserves context with scene-relative timing", () => {
  const ir = defineEpisode({ id: "phone-framing", title: "Framing" }, (story) => {
    const left = story.phone("left");
    const right = story.phone("right");
    story.scene(
      "overview",
      (scene) => {
        scene.frame([left, right], { duration: "2s" });
        scene.frame(left, { at: "2s", duration: "1s", context: [right] });
        expect(scene.now).toBe(0); // Direction reserves time without moving dialogue.
      },
      { at: "1s" },
    );
  }).build();
  expect(ir.durationInFrames).toBe(120);
  const plan = ir.cinematics!.cameraPlans[0];
  expect(plan.shots).toHaveLength(2);
  const rigs = plan.rigs.filter((rig) => rig.id.startsWith("overview-focus"));
  expect(rigs).toHaveLength(2);
  expect(rigs[1].travel).toMatchObject({
    mode: "stabilized",
    mount: { maxDriftPx: [0, 0], subject: { kind: "group" } },
  });
  for (const rig of rigs)
    expect(rig.framingGuard?.subject).toMatchObject({
      kind: "group",
      members: [
        { kind: "device", deviceId: "left" },
        { kind: "device", deviceId: "right" },
      ],
    });
  expect(() =>
    defineEpisode({ id: "empty-phones", title: "Invalid" }, (story) => {
      story.scene("empty", (scene) => scene.frame([], { duration: "1s" }));
    }).build(),
  ).toThrow(/distinct phones/);
  let foreign: Phone;
  defineEpisode({ id: "other", title: "Other" }, (story) => {
    foreign = story.phone("left");
  }).build();
  expect(() =>
    defineEpisode({ id: "foreign-phone", title: "Invalid" }, (story) => {
      const local = story.phone("left");
      story.scene("foreign", (scene) => scene.frame(local, { duration: "1s", context: [foreign] }));
    }).build(),
  ).toThrow(/another episode/);
});

it("accumulates short waits before rounding to frame boundaries", () => {
  const episode = defineEpisode({ id: "short-waits", title: "Short waits" }, (story) => {
    story.scene("wait", (scene) => {
      for (let i = 0; i < 100; i++) scene.wait("10ms");
    });
  });
  expect(episode.build().durationInFrames).toBe(30);
});

it("rejects asynchronous authoring instead of returning an incomplete timeline", () => {
  expect(() =>
    defineEpisode({ id: "async-story", title: "Async" }, async () => {}).build(),
  ).toThrow(/synchronous/);
});

it("treats an explicit zero time as a pin for supporting actions", () => {
  const episode = defineEpisode({ id: "zero-pin", title: "Zero pin" }, (story) => {
    story.scene(
      "scene",
      (scene) => {
        scene.wait("2s");
        scene.caption("At scene start", { at: 0, duration: "1s" });
      },
      { at: "3s" },
    );
  });
  expect(episode.build().events.find((event) => event.kind === "OVERLAY")?.at).toBe(90);
});
