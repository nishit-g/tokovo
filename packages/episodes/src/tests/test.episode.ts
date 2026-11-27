/**
 * Testing Episode
 *
 * Category: test
 * Format: iphone-16-pro
 *
 * @see packages/episodes/README.md
 */

import { defineEpisode } from "../authoring.js";

export default defineEpisode(
  {
    id: "test",
    title: "Testing Episode",
    description: "A Tokovo episode",
    category: "test",
    tags: ["app_whatsapp"],
    format: "iphone-16-pro",
    fps: 30,
    duration: "30s",
  },
  (story) =>
    story
      .device("phone", "iphone16", {
        app: "app_whatsapp",
      })
      .snapshot("app_whatsapp", "phone", {
        conversations: [{ id: "dm_contact", name: "Contact", avatar: "" }],
      })

      // === WHATSAPP TRACK ===
      .whatsapp("phone", "dm_contact", (wa) => {
        // Add your WhatsApp events here:
        wa.switchTo("dm_contact", "0s");
        wa.at("1s").receive("Contact", "Hello! 👋");
        wa.span("3s", "5s").typing("me");
        wa.at("5s").send("Hi there! How are you?");
        wa.at("7s").receive("Contact", "I'm great, thanks!");
      })

      // === AUDIO TRACK (optional) ===
      .audio((_audio) => {
        // _audio.span("0s", "30s").bgm("ambient", { volume: 0.1 });
      })

      // === MARKERS (optional) ===
      .mark("start", "0s"),
);
