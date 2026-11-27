import { createLayoutCinematicSubjectProvider } from "@tokovo/core";

export const LinkedInCinematicSubjects = createLayoutCinematicSubjectProvider({
  ownerId: "app_linkedin",
  entityRegions: { message: ["bubble"] },
  entityForRegion: (region) =>
    region.tags.includes("message") &&
    typeof region.metadata?.messageId === "string" &&
    region.id === region.metadata.messageId
      ? { entityType: "message", entityId: region.metadata.messageId, region: "bubble" }
      : undefined,
  semanticSubjectIds: [
    "li_comment_composer",
    "li_compose_sheet",
    "li_dm_composer",
    "li_dm_focus_message",
    "li_dm_header",
    "li_dm_thread",
    "li_feed",
    "li_header",
    "li_messages_list",
    "li_nav_bar",
    "li_notifications_list",
    "li_post_detail",
    "li_post_focus",
    "li_profile_header",
  ],
});
