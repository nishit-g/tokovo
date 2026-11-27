import { createLayoutCinematicSubjectProvider } from "@tokovo/core";

export const IMessageCinematicSubjects = createLayoutCinematicSubjectProvider({
  ownerId: "app_imessage",
  entityRegions: { message: ["bubble"] },
  entityForRegion: (region) =>
    region.tags.includes("message") && typeof region.metadata?.messageId === "string" && region.id === region.metadata.messageId
      ? { entityType: "message", entityId: region.metadata.messageId, region: "bubble" }
      : undefined,
  semanticSubjectIds: [
    "imessage_chat_header",
    "imessage_composer",
    "imessage_input",
    "imessage_last_message",
    "imessage_list",
    "imessage_list_header",
    "imessage_media",
    "imessage_thread",
  ],
});
