import { describe, expect, it } from "vitest";
import { prepareInputProgram } from "@tokovo/device-keyboard";
import {
  actor,
  cast,
  createEpisodeBuilder as episode,
} from "./code-first-episode.js";

function buildCanonicalAppTracks() {
  return episode("canonical-app-tracks", { fps: 24, duration: "3s" })
    .instagram("phone", (instagram) => {
      instagram.at("1s").navigate("home");
    })
    .linkedin("phone", (linkedin) => {
      linkedin.at("1s").navigate("feed");
    })
    .typewriter("desk", (typewriter) => {
      typewriter.at("1s").key("T");
    })
    .build();
}

describe("canonical code-first app tracks", () => {
  it("hides app factories and inherits the episode fps", () => {
    const ir = buildCanonicalAppTracks();

    expect(ir.events.map((event) => event.appId)).toEqual([
      "app_instagram",
      "app_linkedin",
      "app_typewriter",
    ]);
    expect(ir.events.map((event) => event.at)).toEqual([24, 24, 24]);
  });

  it("allocates declaration order per episode build", () => {
    expect(buildCanonicalAppTracks()).toEqual(buildCanonicalAppTracks());
  });

  it("turns one semantic WhatsApp send into app data and a canonical input session", () => {
    const ir = episode("whatsapp-semantic-input", {
      fps: 30,
      duration: "5s",
    })
      .device("phone", "iphone16", { app: "app_whatsapp" })
      .whatsapp("phone", "dm", (whatsapp) => {
        whatsapp.at("3s").send("I’ll fix it now.", {
          input: {
            duration: "2s",
            style: "natural",
            correction: {
              typed: "I’ll fox it now.",
              replace: "fox",
              with: "fix",
            },
          },
        });
      })
      .build();

    expect(ir.events).toHaveLength(1);
    expect(ir.events[0]).toMatchObject({
      kind: "APP",
      type: "MESSAGE_SENT",
      at: 90,
      payload: { text: "I’ll fix it now." },
    });
    expect(ir.events[0]?.payload).not.toHaveProperty("input");
    expect(ir.inputSessions).toHaveLength(1);
    expect(ir.inputSessions?.[0]).toMatchObject({
      deviceId: "phone",
      appInstanceId: "phone:app_whatsapp",
      fieldId: "composer",
      startFrame: 30,
      submitAtFrame: 90,
      expectedFinalValue: "I’ll fix it now.",
      keyboard: { returnKey: "send" },
    });

    const program = prepareInputProgram(
      (ir.inputSessions ?? []).map((session) => ({ ...session, fps: ir.fps })),
    );
    expect(
      program.sessions[0]?.operations.map((operation) => operation.type),
    ).toEqual(
      expect.arrayContaining([
        "focus",
        "insert",
        "setSelection",
        "replaceRange",
        "submit",
        "blur",
      ]),
    );
  });

  it("binds X post, reply, and DM typing to their exact canonical fields", () => {
    const ir = episode("x-semantic-input", { fps: 30, duration: "8s" })
      .device("phone", "iphone16", { app: "app_x" })
      .x("phone", (x) => {
        x.at("3s").postTweet(
          {
            id: "tw_launch",
            authorId: "u_me",
            text: "Launch now",
            createdAt: 1_782_000_000_000,
          },
          { input: { duration: "2s", style: "fast" } },
        );
        x.at("5s").replyTweet(
          {
            id: "tw_reply",
            authorId: "u_me",
            replyToId: "tw_launch",
            text: "On it",
            createdAt: 1_782_000_002_000,
          },
          { input: { duration: "1.5s", style: "fast" } },
        );
        x.at("7s").sendMessage(
          {
            id: "msg_launch",
            threadId: "dm_launch",
            senderId: "u_me",
            text: "Ship it",
            createdAt: 1_782_000_004_000,
          },
          { input: { duration: "1.5s", style: "fast" } },
        );
      })
      .build();

    expect(ir.events.map((event) => event.type)).toEqual([
      "TWEET_CREATE",
      "TWEET_REPLY",
      "DM_SEND",
    ]);
    expect(
      ir.inputSessions?.map((session) => ({
        fieldId: session.fieldId,
        submitAtFrame: session.submitAtFrame,
        returnKey: session.keyboard.returnKey,
      })),
    ).toEqual([
      { fieldId: "post", submitAtFrame: 90, returnKey: "return" },
      {
        fieldId: "tweet:tw_launch:reply",
        submitAtFrame: 150,
        returnKey: "return",
      },
      {
        fieldId: "thread:dm_launch:composer",
        submitAtFrame: 210,
        returnKey: "send",
      },
    ]);
  });

  it("authors scene-local time, reusable cast identities, handles, and camera intent", () => {
    let revealSubject: unknown;
    let postSubject: unknown;
    const people = cast({
      me: actor("me", {
        name: "Me",
        identities: { x: { id: "x_me", handle: "me" } },
      }),
      riya: actor("riya", {
        name: "Riya",
        identities: {
          whatsapp: { name: "Riya G." },
          x: { id: "x_riya", handle: "riya" },
        },
      }),
    });

    const ir = episode("scene-language", {
      fps: 30,
      duration: "12s",
      pacing: { hold: 0, settle: 0, typing: false },
    })
      .scene(
        "reveal",
        (scene) => {
          scene.conversation(
            {
              app: "whatsapp",
              deviceId: "phone",
              conversationId: "dm_riya",
              currentActor: people.me,
            },
            (chat) => {
              chat.open().wait("1s");
              const reveal = chat.receive(
                people.riya,
                "You should probably see this.",
                {
                  hold: "1.5s",
                },
              );
              revealSubject = reveal.subject;
              chat.reply("That explains everything.", reveal, {});
            },
          );
        },
        { at: "2s", duration: "5s" },
      )
      .scene(
        "reaction",
        (scene) => {
          scene.social(
            { app: "x", deviceId: "phone", currentActor: people.me },
            (social) => {
              const post = social.post("A normal day online.", {
                id: "post_reaction",
              });
              postSubject = post.subject;
              social.wait("1s").comment(post, people.riya, "Define normal.");
            },
          );
        },
        { at: "8s", duration: "3s" },
      )
      .build();

    expect(people.riya.identity("whatsapp")).toMatchObject({
      id: "riya",
      name: "Riya G.",
    });
    expect(
      ir.events
        .filter((event) => event.kind === "APP")
        .map((event) => event.at),
    ).toEqual([60, 90, 135, 240, 270]);
    expect(revealSubject).toEqual({
      kind: "entity",
      deviceId: "phone",
      appId: "app_whatsapp",
      entityType: "message",
      entityId: "reveal-message-0",
      region: "bubble",
    });
    expect(postSubject).toEqual({
      kind: "entity",
      deviceId: "phone",
      appId: "app_x",
      entityType: "tweet",
      entityId: "post_reaction",
      region: "card",
    });
    expect(ir.sections).toEqual([
      { id: "reveal", startFrame: 60, endFrame: 210 },
      { id: "reaction", startFrame: 240, endFrame: 330 },
    ]);
  });

  it("gives every device episode a native Camera VNext plan", () => {
    const ir = episode("automatic-director", { fps: 24, duration: "4s" })
      .device("phone", "iphone16", { app: "app_whatsapp" })
      .whatsapp("phone", "dm", (whatsapp) => {
        whatsapp.at("1s").receive("Riya", "Camera, take this one.");
      })
      .build();

    expect(ir.events.some((event) => event.kind === "CAMERA")).toBe(false);
    expect(ir.cinematics).toMatchObject({
      defaultCameraPlanId: "default",
      cameraPlans: [{ id: "default", fps: 24, durationInFrames: 96 }],
    });
  });

  it("keeps conversation verbs consistent across every messaging surface", () => {
    const me = actor("me", { name: "Me" });
    const riya = actor("riya", { name: "Riya" });
    const builder = episode("conversation-surfaces", {
      fps: 30,
      duration: "3s",
    });

    builder.scene(
      "all chats",
      (scene) => {
        scene.conversation(
          {
            app: "whatsapp",
            deviceId: "phone",
            conversationId: "wa",
            currentActor: me,
          },
          (chat) => {
            chat.send("sent");
            chat.receive(riya, "received");
          },
        );
        scene.conversation(
          {
            app: "imessage",
            deviceId: "phone",
            conversationId: "im",
            currentActor: me,
          },
          (chat) => {
            chat.send("sent");
            chat.receive(riya, "received");
          },
        );
        scene.conversation(
          {
            app: "snapchat",
            deviceId: "phone",
            conversationId: "sc",
            currentActor: me,
          },
          (chat) => {
            chat.send("sent");
            chat.receive(riya, "received");
          },
        );
        scene.conversation(
          {
            app: "teams",
            deviceId: "phone",
            conversationId: "teams",
            currentActor: me,
          },
          (chat) => {
            chat.send("sent");
            chat.receive(riya, "received");
          },
        );
        for (const app of ["instagram", "linkedin", "x"] as const) {
          scene.conversation(
            {
              app,
              deviceId: "phone",
              conversationId: `${app}-dm`,
              currentActor: me,
            },
            (chat) => {
              chat.send("sent");
              chat.receive(riya, "received");
            },
          );
        }
      },
      {
        at: "0s",
        duration: "2s",
        pacing: { hold: 0, settle: 0, typing: false },
      },
    );

    const appIds = new Set(
      builder
        .build()
        .events.filter((event) => event.kind === "APP")
        .map((event) => event.appId),
    );
    expect(appIds).toEqual(
      new Set([
        "app_whatsapp",
        "app_imessage",
        "app_snapchat",
        "app_teams",
        "app_instagram",
        "app_linkedin",
        "app_x",
      ]),
    );
  });

  it("keeps social verbs consistent across Instagram, LinkedIn, and X", () => {
    const me = actor("me", { name: "Me" });
    const riya = actor("riya", { name: "Riya" });
    const ir = episode("social-surfaces", { fps: 30, duration: "3s" })
      .scene(
        "all feeds",
        (scene) => {
          for (const app of ["instagram", "linkedin", "x"] as const) {
            scene.social(
              { app, deviceId: "phone", currentActor: me },
              (social) => {
                const post = social.post(`post on ${app}`, {
                  ...(app === "instagram"
                    ? { mediaUrl: "/media/founder-whiteboard.jpg" }
                    : {}),
                });
                social.comment(post, riya, `reply on ${app}`);
                social.open(post);
              },
            );
          }
        },
        {
          at: "0s",
          duration: "2s",
          pacing: { hold: 0, settle: 0, typing: false },
        },
      )
      .build();

    expect(
      new Set(
        ir.events
          .filter((event) => event.kind === "APP")
          .map((event) => event.appId),
      ),
    ).toEqual(new Set(["app_instagram", "app_linkedin", "app_x"]));
  });

  it("fails when relative timing escapes a declared scene", () => {
    expect(() =>
      episode("scene-bounds", { fps: 30, duration: "3s" }).scene(
        "short",
        (scene) => scene.wait("1.1s"),
        { at: "0s", duration: "1s" },
      ),
    ).toThrow(/exceeds its 30-frame duration/);
  });
});
