import { actor, defineEpisode } from "../authoring.js";

const contact = actor("contact", { name: "Contact" });

export default defineEpisode(
  {
    id: "new-dx-test",
    title: "Automatic Conversation",
    description:
      "A complete conversation with automatic typing, reading holds, camera focus, and captions.",
    category: "test",
    tags: ["whatsapp", "authoring", "auto-timing"],
    clock: "2026-01-01T10:00:00Z",
  },
  (story) => {
    const conversation = story
      .phone("phone")
      .app("whatsapp")
      .chat({
        with: contact,
        as: actor("me", { name: "Me" }),
      });

    story.scene("arrival", (scene) => {
      scene.conversation(conversation, (chat) => {
        const arrival = chat.receive(contact, "I am here. Where are you?");
        scene.frame(arrival);
        scene.caption("The timing follows the dialogue.", {
          at: arrival.visible,
          duration: "2s",
        });
        chat.reply("Coming down now!", arrival);
      });
    });
    story.scene("finish", (scene) => scene.wait("1s"));
  },
);
