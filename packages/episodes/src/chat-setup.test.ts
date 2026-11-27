import { expect, it } from "vitest";
import { prepareTrackEpisode } from "@tokovo/compiler";
import { WhatsAppPlugin } from "@tokovo/apps-whatsapp/plugin";
import { IMessagePlugin } from "@tokovo/apps-imessage/plugin";
import { SnapchatPlugin } from "@tokovo/apps-snapchat/plugin";
import { TeamsPlugin } from "@tokovo/apps-teams/plugin";
import { InstagramPlugin } from "@tokovo/apps-instagram/plugin";
import { LinkedInPlugin } from "@tokovo/apps-linkedin/plugin";
import { XPlugin } from "@tokovo/apps-x/plugin";
import type { TeamsState } from "@tokovo/apps-teams/contract";
import { actor, defineEpisode } from "./authoring.js";

const self = actor("lead", { name: "Lead" });
const contact = actor("contact", { name: "Contact", avatar: "/avatars/contact.svg" });
const reviewer = actor("reviewer", { name: "Reviewer" });
const plugins = {
  whatsapp: WhatsAppPlugin,
  imessage: IMessagePlugin,
  snapchat: SnapchatPlugin,
  teams: TeamsPlugin,
  instagram: InstagramPlugin,
  linkedin: LinkedInPlugin,
  x: XPlugin,
};

it.each(Object.keys(plugins) as (keyof typeof plugins)[])(
  "declares multiple %s chats without losing the first view or state",
  (app) => {
    const story = defineEpisode({ id: `setup-${app}`, title: "Setup" }, (story) => {
      const phone = story.phone("phone", { app: `app_${app}` });
      const first = phone.app(app).chat({ id: "first", with: contact, as: self });
      phone.app(app).chat({ id: "second", with: [contact, reviewer], as: self });
      story.scene("message", (scene) =>
        scene.conversation(first, (chat) => {
          chat.receive(contact, "Ready.");
          chat.send("Go.", { typing: false });
        }),
      );
      if (app === "teams")
        story.scene("advanced", (scene) =>
          scene.teams(phone.id, (track) => {
            track
              .at(0)
              .sendMessage({ target: { kind: "dm", dmId: "first" }, text: "Detailed control." });
          }),
        );
    });
    const ir = story.build();
    expect(story.build()).toEqual(ir);
    const snapshot = ir.appSnapshots[0].snapshot as Record<string, unknown>;
    expect(snapshot.conversations ?? snapshot.threads ?? snapshot.dms).toHaveLength(2);
    expect(Object.values(ir.initialViews[0].view as object)).toContain("first");
    const prepared = prepareTrackEpisode(ir, [plugins[app]], { validate: true, log: false });
    if (app === "teams") {
      expect(
        (prepared.initialWorld.appInstances["phone:app_teams"] as TeamsState).currentUserId,
      ).toBe("lead");
      for (const event of prepared.events)
        if (event.kind === "APP") TeamsPlugin.reducer(prepared.initialWorld, event);
      const state = prepared.initialWorld.appInstances["phone:app_teams"] as TeamsState;
      expect(
        Object.values(state.messages).find((message) => message.text === "Go.")?.isFromMe,
      ).toBe(true);
      expect(
        Object.values(state.messages).find((message) => message.text === "Detailed control."),
      ).toMatchObject({ senderId: "lead", isFromMe: true });
      const incoming = prepared.notificationProgram.records.find(
        (intent) => intent.content.body === "Ready.",
      );
      expect(incoming?.reply?.target.appEvent?.payload).toMatchObject({ senderId: "lead" });
    }
  },
);

it("preserves seeded history and explicit views, allows selecting another chat, and honors identities", () => {
  const story = defineEpisode({ id: "seed-preserved", title: "Setup" }, (story) => {
    const phone = story.phone("phone", { app: "app_imessage" });
    phone
      .app("imessage")
      .seed({
        conversations: [{ id: "history", participants: [], transport: "imessage", unreadCount: 3 }],
      })
      .view({ screen: "list" });
    phone.app("imessage").chat({ id: "new", with: contact, as: self });
    phone.app("imessage").chat({ id: "selected", with: reviewer, as: self, open: true });
  });
  const ir = story.build();
  expect(ir.appSnapshots[0].snapshot).toMatchObject({
    conversations: [{ id: "history", unreadCount: 3 }, { id: "new" }, { id: "selected" }],
  });
  expect(ir.initialViews[0].view).toMatchObject({ conversationId: "selected" });
  const other = actor("global", {
    name: "Global",
    avatar: "/avatar.svg",
    identities: { imessage: { id: "local", name: "Local" } },
  });
  expect(other.identity("imessage")).toMatchObject({
    id: "local",
    name: "Local",
    avatar: "/avatar.svg",
  });
});

it("rejects duplicate declarations, participants, and account changes", () => {
  for (const invalid of ["duplicate", "participants", "account"] as const) {
    const story = defineEpisode({ id: invalid, title: invalid }, (story) => {
      const app = story.phone("phone").app("x");
      app.chat({ id: "one", with: contact, as: self });
      app.chat({
        id: invalid === "duplicate" ? "one" : "two",
        with: invalid === "participants" ? [contact, contact] : contact,
        as: invalid === "account" ? reviewer : self,
      });
    });
    expect(() => story.build()).toThrow(/already exists|distinct|App account/);
  }
});
