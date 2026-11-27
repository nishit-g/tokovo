import { createLayoutCinematicSubjectProvider } from "@tokovo/core";

export const TeamsCinematicSubjects = createLayoutCinematicSubjectProvider({
  ownerId: "app_teams",
  entityRegions: { message: ["bubble"] },
  entityForRegion: (region) =>
    region.tags.includes("message") && typeof region.metadata?.messageId === "string"
      ? { entityType: "message", entityId: region.metadata.messageId, region: "bubble" }
      : undefined,
  semanticSubjectIds: [
    "teams_call_controls",
    "teams_call_grid",
    "teams_call_header",
    "teams_call_surface",
    "teams_composer",
    "teams_content",
    "teams_filters",
    "teams_header",
    "teams_message_list",
    "teams_surface",
    "teams_tabbar",
    "teams_thread",
    "teams_thread_context",
    "teams_thread_date",
    "teams_typing_indicator",
  ],
});
