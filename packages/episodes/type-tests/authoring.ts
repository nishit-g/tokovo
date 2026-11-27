import { actor, defineEpisode } from "../src/authoring.js";

const me = actor("me", { name: "Me" });
const contact = actor("contact", { name: "Contact" });
defineEpisode({ id: "types", title: "Types" }, (story) => {
  const phone = story.phone("phone");
  const teams = phone.app("teams").chat({ with: contact, as: me });
  const messages = phone.app("imessage").chat({ with: contact, as: me });
  const snaps = phone.app("snapchat").chat({ with: contact, as: me });
  // @ts-expect-error Social chats require an account when binding an existing thread.
  phone.app("x").chat("missing-account");
  story.scene("types", (scene) => {
    scene.frame(phone, { duration: "1s" });
    scene.frame([phone], { duration: "1s", at: "2s" });
    // @ts-expect-error Phones have no action duration to inherit.
    scene.frame(phone);
    scene.social({ app: "x", deviceId: "phone", currentActor: me }, (social) => {
      const post = social.post("News");
      social.react(post, "like");
      // @ts-expect-error X only supports likes through this adapter.
      social.open(post).react(post, "celebrate");
    });
    scene.social({ app: "instagram", deviceId: "phone", currentActor: me }, (social) => {
      // @ts-expect-error Instagram posts need an image.
      social.post("News");
      social.post("News", { mediaUrl: "/image.png" });
    });
    scene.conversation(teams, (chat) => {
      chat.send("Hello");
      // @ts-expect-error Teams has no media message adapter.
      chat.sendMedia({ kind: "image", url: "/image.png" });
      // @ts-expect-error Chaining must preserve the app's capabilities.
      chat.at("1s").wait("1s").sendMedia({ kind: "image", url: "/image.png" });
      // @ts-expect-error Teams has no structured typing adapter.
      chat.send("Hello", { typing: { duration: "1s" } });
    });
    scene.conversation(messages, (chat) => {
      const image = chat.sendMedia({ kind: "image", url: "/image.png" });
      chat.react(image, { tapback: "heart" });
      // @ts-expect-error iMessage uses tapbacks, not WhatsApp emoji reactions.
      chat.react(image, { emoji: "❤️" });
      chat.reply("Yes", image, { typing: { duration: "1s" } });
      // @ts-expect-error The timed media viewer is Snapchat-only.
      chat.viewMedia(image);
    });
    scene.conversation(snaps, (chat) => {
      const image = chat.receiveMedia(contact, { kind: "image", url: "/image.png" });
      chat.viewMedia(image);
      const text = chat.send("Hello");
      // @ts-expect-error Plain messages are not media handles.
      chat.viewMedia(text);
      // @ts-expect-error Snapchat has no quoted-reply adapter.
      chat.reply("Hello", text);
    });
  });
});
