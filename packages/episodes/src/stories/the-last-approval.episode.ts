import { actor, defineEpisode } from "../authoring.js";

const lead = actor("u_me", { name: "Lead" });
const producer = actor("producer", { name: "Producer" });
const editor = actor("editor", { name: "Editor" });

export default defineEpisode(
  {
    id: "the-last-approval",
    title: "The Last Approval",
    description:
      "Two phones, three apps, a last-minute correction, and one call before launch. Authored with automatic timing and action references.",
    category: "production",
    catalogType: "story",
    visibility: "public",
    tags: ["story", "authoring", "multi-device", "imessage", "teams", "snapchat"],
    clock: "2026-09-25T09:41:00Z",
    pacing: { maxHold: "3s" },
  },
  (story) => {
    const personal = story.phone("personal", { app: "app_imessage", notificationUX: "native" });
    const work = story.phone("work", {
      profile: "pixel",
      app: "app_teams",
      notificationUX: "native",
    });
    const messages = personal.app("imessage");
    const approval = messages.chat({ id: "approval", with: producer, as: lead });
    const launch = work.app("teams").chat({ id: "launch", with: editor, as: lead });
    const proof = personal.app("snapchat").chat({ id: "proof", with: producer, as: lead });

    story.scene("two-deadlines", (scene) => {
      scene.frame([personal, work], { at: 0, duration: "3s" });
      scene.parallel(
        (left) =>
          left.conversation(approval, (chat) =>
            chat.receive(producer, "Please tell me this is the approved version."),
          ),
        (right) =>
          right.conversation(launch, (chat) =>
            chat.receive(editor, "Holding the launch. Waiting for your sign-off."),
          ),
      );
      scene.caption("One approval. Two conversations.", { at: 0, duration: "3s" });
    });

    story.scene("the-evidence", (scene) => {
      scene.conversation(approval, (chat) => {
        const board = chat.receiveMedia(
          producer,
          { kind: "image", url: "/media/apology-template.svg" },
          { hold: "3s" },
        );
        scene.frame(board);
        const reply = chat.reply(
          "That still has placeholder copy. Send the corrected proof.",
          board,
        );
        scene.frame(reply);
        chat.react(board, { tapback: "exclamation" });
      });
    });

    story.scene("hold-the-launch", (scene) => {
      scene.conversation(launch, (chat) => {
        const hold = chat.send("Keep the launch paused. One image is still wrong.");
        scene.frame(hold);
        chat.receive(editor, "Paused. I will wait for the final word.");
      });
    });

    story.scene("proof-arrives", (scene) => {
      const notification = scene.notify(proof, {
        content: { title: producer.name, body: "Corrected proof is here." },
        foregroundBehavior: "present",
        hold: "2s",
      });
      scene.frame(notification, { context: [work] });
      scene.tap(notification);
      scene.conversation(proof, (chat) => {
        const snap = chat.receiveMedia(
          producer,
          { kind: "image", url: "/media/launch-board.svg", caption: "Final proof" },
          { hold: 0 },
        );
        scene.frame(chat.viewMedia(snap));
        chat.send("Got it. Call me to confirm.");
      });
    });

    story.scene("the-call", (scene) => {
      const call = scene.call(personal, producer, { ring: "2s", duration: "4s" });
      scene.frame(call);
      scene.caption("Approved. Publish the correction.", { at: call.answered, duration: "3s" });
    });

    story.scene("release", (scene) => {
      scene.parallel(
        (left) => {
          left.open(messages);
          left.conversation(approval, (chat) => {
            const sent = chat.send("Approved. Thank you for catching it.");
            chat.react(sent, { tapback: "heart" });
          });
        },
        (right) =>
          right.conversation(launch, (chat) => {
            const go = chat.send("Final proof approved. You can launch.");
            right.frame(go);
            chat.receive(editor, "Live. This time, the right version.");
          }),
      );
      scene.wait("1s");
    });
  },
);
