import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { prepareTrackEpisode } from "@tokovo/compiler";
import type { WorldState } from "@tokovo/core";
import { IMessagePlugin } from "@tokovo/apps-imessage/plugin";
import { TeamsPlugin } from "@tokovo/apps-teams/plugin";
import { SnapchatPlugin } from "@tokovo/apps-snapchat/plugin";
import { actor, defineEpisode } from "./authoring.js";
import story from "./stories/the-last-approval.episode.js";

const contact = actor("contact", { name: "Contact" });

describe("app and device authoring capabilities", () => {
  it.each(["instagram", "linkedin", "x"] as const)(
    "keeps %s post media and reactions bound to the saved post",
    (app) => {
      const ir = defineEpisode({ id: `social-${app}`, title: "Social" }, (story) => {
        story.scene("feed", (scene) =>
          scene.social({ app, deviceId: "phone", currentActor: contact }, (social) => {
            const post = social.post("Approved", {
              id: "saved",
              mediaUrl: "/media/launch-board.svg",
            });
            social.post("A later post", { mediaUrl: "/media/launch-board.svg" });
            social.react(post);
          }),
        );
      }).build();
      const events = ir.events.filter((event) => event.kind === "APP");
      const post = events.find((event) => (event.payload as { id?: string }).id === "saved");
      expect(post?.payload).toMatchObject(
        app === "instagram"
          ? { imageUrl: "/media/launch-board.svg" }
          : { media: { type: "image", urls: ["/media/launch-board.svg"] } },
      );
      expect(events.at(-1)?.payload).toMatchObject(
        app === "x"
          ? { tweetId: "saved", userId: contact.id }
          : { postId: "saved", userId: contact.id },
      );
    },
  );

  it("uses bundled sounds for every app in the demanding story", () => {
    for (const plugin of [IMessagePlugin, TeamsPlugin, SnapchatPlugin]) {
      for (const file of Object.values(plugin.assets?.sounds ?? {})) {
        expect(
          fs.existsSync(new URL(`../../assets/public/sounds/${file}`, import.meta.url)),
          `${plugin.id}: ${file}`,
        ).toBe(true);
      }
    }
  });

  it("uses declared video duration unless the author overrides its hold", () => {
    const build = (hold?: string) =>
      defineEpisode({ id: "video-hold", title: "Video", pacing: { settle: 0 } }, (story) => {
        story.scene("clip", (scene) =>
          scene.conversation(
            { app: "imessage", deviceId: "phone", conversationId: "dm" },
            (chat) => {
              chat.sendMedia(
                { kind: "video", url: "/media/launch-clip.mp4", duration: 4 },
                { hold },
              );
            },
          ),
        );
      }).build();
    expect(() =>
      defineEpisode({ id: "unknown-video", title: "Unknown video" }, (story) => {
        story.scene("clip", (scene) =>
          scene.conversation(
            { app: "imessage", deviceId: "phone", conversationId: "dm" },
            (chat) => {
              chat.sendMedia({ kind: "video", url: "/media/launch-clip.mp4" });
            },
          ),
        );
      }).build(),
    ).toThrow(/duration or an explicit hold/);
    expect(build().durationInFrames).toBe(120);
    expect(build("1s").durationInFrames).toBe(30);
  });

  it("rejects a Snapchat initial view whose conversation was not seeded", () => {
    const invalid = defineEpisode({ id: "bad-snap-view", title: "Invalid view" }, (story) => {
      story
        .phone("phone", { app: "app_snapchat" })
        .app("snapchat")
        .seed({ conversations: [] })
        .view({ screen: "chat", conversationId: "missing" });
    });
    expect(() =>
      prepareTrackEpisode(invalid.build(), [SnapchatPlugin], { validate: true, log: false }),
    ).toThrow(/unknown conversation/);
  });

  it("compiles the complete multi-app story including notification navigation and call phases", () => {
    const ir = story.build();
    const prepared = prepareTrackEpisode(ir, [IMessagePlugin, TeamsPlugin, SnapchatPlugin], {
      validate: true,
      log: false,
    });
    expect(story.build()).toEqual(ir);
    expect(ir.devices).toHaveLength(2);
    expect(story.config.apps).toEqual(
      expect.arrayContaining(["app_imessage", "app_teams", "app_snapchat"]),
    );
    expect(prepared.notificationProgram?.actionEffects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: expect.objectContaining({
            appEvent: expect.objectContaining({
              type: "SNAPCHAT_CONVERSATION_OPEN",
              payload: { conversationId: "proof" },
            }),
          }),
        }),
      ]),
    );
    const openedSnap = ir.events.find(
      (event) => event.kind === "APP" && event.type === "SNAPCHAT_SNAP_OPEN",
    );
    expect(openedSnap).toBeDefined();
    const snapId = (openedSnap?.payload as { messageId: string }).messageId;
    expect(
      ir.events.some(
        (event) =>
          event.at < openedSnap!.at &&
          (event.payload as { messageId?: string }).messageId === snapId,
      ),
    ).toBe(true);
    expect(
      ir.events.some(
        (event) =>
          event.at > openedSnap!.at &&
          event.kind === "APP" &&
          event.type === "SNAPCHAT_CONVERSATION_OPEN",
      ),
    ).toBe(true);
    const calls = ir.events.filter(
      (event) =>
        event.kind === "DEVICE" &&
        ["INCOMING_CALL", "CALL_ANSWERED", "CALL_ENDED"].includes(event.type),
    );
    expect(calls.map((event) => event.type)).toEqual([
      "INCOMING_CALL",
      "CALL_ANSWERED",
      "CALL_ENDED",
    ]);
    expect(calls[1].at - calls[0].at).toBe(60);
    expect(calls[2].at - calls[1].at).toBe(120);
    expect(ir.durationInFrames).toBeGreaterThan(calls[2].at);
  });

  it.each([IMessagePlugin, TeamsPlugin])(
    "keeps saved message camera identity after a later message arrives ($id)",
    (plugin) => {
      const provider = plugin.cinematicSubjects!;
      const layout = {
        semantic: {
          regions: {
            first: {
              id: "saved",
              tags: ["message"],
              metadata: { messageId: "saved" },
              rect: { x: 10, y: 100, width: 200, height: 60 },
            },
            second: {
              id: "later",
              tags: ["message"],
              metadata: { messageId: "later" },
              rect: { x: 20, y: 200, width: 180, height: 60 },
            },
          },
          groups: { message: ["first", "second"] },
        },
      };
      const regions = {
        ...layout.semantic.regions,
        ...(plugin.id === "app_imessage"
          ? { alias: { ...layout.semantic.regions.second, id: "imessage_last_message" } }
          : {}),
      };
      const subjects = provider.project(
        {} as WorldState,
        { semantic: { ...layout.semantic, regions } },
        "phone",
      );
      expect(provider.schema.entityRegions.message).toContain("bubble");
      expect(subjects.filter((subject) => subject.ref.kind === "entity")).toHaveLength(2);
      expect(
        subjects.find(
          (subject) => subject.ref.kind === "entity" && subject.ref.entityId === "saved",
        )?.rect.y,
      ).toBe(100);
      expect(
        subjects.some(
          (subject) => subject.ref.kind === "semantic" && subject.ref.subjectId === "saved",
        ),
      ).toBe(true);
    },
  );

  it("binds media and tapbacks to their original message IDs at a nonzero scene offset", () => {
    const episode = defineEpisode({ id: "media-reaction", title: "Media reaction" }, (story) => {
      story.phone("phone", { app: "app_imessage" });
      story.scene("opening", (scene) => scene.wait("2s"));
      story.scene("chat", (scene) =>
        scene.conversation({ app: "imessage", deviceId: "phone", conversationId: "dm" }, (chat) => {
          const image = chat.receiveMedia(
            contact,
            { kind: "image", url: "/media/launch-board.svg" },
            { id: "proof" },
          );
          chat.send("A later message");
          const reaction = chat.react(image, { tapback: "heart" });
          scene.frame(reaction);
        }),
      );
    });
    const ir = episode.build();
    const media = ir.events.find(
      (event) => event.kind === "APP" && event.type === "IMESSAGE_MESSAGE_RECEIVE",
    );
    expect(media?.at).toBe(60);
    expect(media?.payload).toMatchObject({
      messageId: "proof",
      attachments: [{ kind: "image", url: "/media/launch-board.svg" }],
    });
    expect(
      ir.events.find((event) => event.kind === "APP" && event.type === "IMESSAGE_TAPBACK_ADD")
        ?.payload,
    ).toMatchObject({ messageId: "proof", type: "heart" });
  });

  it("rejects competing calls and unavailable message capabilities", () => {
    expect(() =>
      defineEpisode({ id: "calls", title: "Calls" }, (story) => {
        const phone = story.phone("phone");
        story.scene("overlap", (scene) =>
          scene.parallel(
            (a) => a.call(phone, contact, { duration: "2s" }),
            (b) => b.call(phone, contact, { duration: "1s" }),
          ),
        );
      }).build(),
    ).toThrow(/Overlapping calls/);
    expect(() =>
      defineEpisode({ id: "unsupported-media", title: "Media" }, (story) => {
        story.scene("chat", (scene) =>
          scene.conversation({ app: "teams", deviceId: "phone", conversationId: "dm" }, (chat) => {
            chat.sendMedia({ kind: "image", url: "/media/launch-board.svg" });
          }),
        );
      }).build(),
    ).toThrow(/media is not supported/);
  });
});
