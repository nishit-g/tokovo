import { actor, cast, defineEpisode, type StoryBuilder } from "../authoring.js";

export const afterHoursCast = cast({
  producer: actor("producer", { name: "Producer" }),
  editor: actor("editor", { name: "Editor" }),
  source: actor("source", { name: "Source" }),
});

export interface AfterHoursEpisode {
  part: 1 | 2 | 3;
  title: string;
  app: "instagram" | "linkedin" | "snapchat";
  briefing: string;
  response: string;
  evidence: string;
  followUp: string;
  verdict: string;
  history: readonly string[];
}

// Ordinary typed functions keep recurring setup local to the show.
function setUpAfterHours(story: StoryBuilder, episode: AfterHoursEpisode) {
  const { producer, editor, source } = afterHoursCast;
  const personal = story.phone("personal", { app: "app_imessage" });
  const work = story.phone("work", { app: `app_${episode.app}`, profile: "pixel" });
  const inbox = personal
    .app("imessage")
    .seed({
      conversations: [
        {
          id: "desk",
          transport: "imessage",
          unreadCount: 0,
          participants: [
            { ...producer.identity("imessage"), isMe: true },
            editor.identity("imessage"),
          ],
          messages: episode.history.map((text, index) => ({
            id: `previous-${index}`,
            conversationId: "desk",
            senderId: producer.id,
            senderName: producer.name,
            kind: "text" as const,
            tapbacks: [],
            fromMe: true,
            text,
            timestamp: 0,
            status: "read" as const,
          })),
        },
      ],
    })
    .view({ screen: "chat", conversationId: "desk" });
  return {
    personal,
    work,
    desk: inbox.chat("desk", producer),
    source: work.app(episode.app).chat({ id: "source", with: source, as: producer }),
  };
}

export function createAfterHoursEpisode(episode: AfterHoursEpisode) {
  return defineEpisode(
    {
      id: `after-hours-${episode.part}`,
      title: `After Hours ${episode.part}: ${episode.title}`,
      description:
        "A recurring two-phone newsroom story with shared cast, seeded continuity, automatic typing, and exact message focus.",
      category: "production",
      catalogType: "story",
      visibility: "public",
      tags: ["story", "series", "authoring", "imessage", episode.app],
      clock: `2026-09-${24 + episode.part}T21:41:00Z`,
      pacing: { maxHold: "3s" },
    },
    (story) => {
      const phones = setUpAfterHours(story, episode);
      story.scene("briefing", (scene) => {
        scene.frame([phones.personal, phones.work], { duration: "2s" });
        scene.conversation(phones.desk, (chat) => {
          chat.receive(afterHoursCast.editor, episode.briefing);
          chat.send(episode.response);
        });
      });
      story.scene("evidence", (scene) => {
        scene.conversation(phones.source, (chat) => {
          const evidence = chat.receive(afterHoursCast.source, episode.evidence);
          const followUp = chat.receive(afterHoursCast.source, episode.followUp);
          // Focus the original evidence after a second message arrives.
          scene.frame(evidence, { at: followUp.end, duration: "2s", context: [phones.personal] });
        });
      });
      story.scene("decision", (scene) => {
        scene.conversation(phones.desk, (chat) => {
          const sent = chat.send(episode.verdict);
          scene.frame(sent, { context: [phones.work] });
          chat.react(sent, { tapback: "thumbsUp" });
        });
      });
    },
  );
}

const firstVerdict = "Hold the headline. We need the original.";
const secondVerdict = "The timestamp matches. Check the location.";
export const afterHoursEpisodes: readonly [AfterHoursEpisode, AfterHoursEpisode, AfterHoursEpisode] = [
  {
    part: 1,
    title: "The Screenshot",
    app: "instagram",
    history: [],
    briefing: "A screenshot just landed. Can we use it?",
    response: "Let me check the source first.",
    evidence: "This was posted before the announcement.",
    followUp: "I still have the original file.",
    verdict: firstVerdict,
  },
  {
    part: 2,
    title: "The Timestamp",
    app: "linkedin",
    history: [firstVerdict],
    briefing: "The original is here. Does the timeline hold?",
    response: "Checking it against the public record now.",
    evidence: "The meeting ended at six. The post went up at seven.",
    followUp: "The calendar invite confirms it.",
    verdict: secondVerdict,
  },
  {
    part: 3,
    title: "The Correction",
    app: "snapchat",
    history: [firstVerdict, secondVerdict],
    briefing: "One last check before we publish.",
    response: "The source is at the location now.",
    evidence: "Same building. Different entrance. The caption is wrong.",
    followUp: "Please correct the location before this spreads.",
    verdict: "Publish the correction. Keep the evidence attached.",
  },
];
