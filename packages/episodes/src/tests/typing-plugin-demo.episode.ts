import { defineEpisode } from "../authoring.js";
import { TypingIndicatorPlugin } from "@tokovo/compiler";

export default defineEpisode(
  {
    id: "typing-plugin-test-demo",
    title: "Typing Indicator Plugin Demo",
    description: "Demonstrates TypingIndicatorPlugin eliminating boilerplate",
    category: "test",
    tags: ["typing", "plugin", "demo"],
    format: "1080x1920",
    fps: 30,
    duration: "30s",
  },
  (story) =>
    story
      .device("phone", "iphone16", {
        app: "app_whatsapp",
      })
      .snapshot("app_whatsapp", "phone", {
        conversations: [
          { id: "dm_sarah", name: "Sarah", avatar: "/avatars/sarah.jpg" },
        ],
      })
      .whatsapp("phone", "dm_sarah", (wa) => {
        wa.switchTo("dm_sarah", "0s");
        wa.at("2s").receive("Sarah", "Hey!");
        wa.at("4s").send("Hey back!");
        wa.at("7s").receive("Sarah", "How are you doing today?");
        wa.at("10s").send("Good! Just working on this cool project");
        wa.at("15s").receive("Sarah", "Nice! Tell me more about it");
        wa.at("20s").send("It's a video phone simulator");
        wa.at("25s").receive("Sarah", "Wow that sounds amazing!");
      })
      .use(
        new TypingIndicatorPlugin({
          mode: "auto",
          charsPerSecond: 12,
          characterProfiles: {
            Sarah: {
              charsPerSecond: 15,
              burstTyping: true,
              realisticPauses: true,
            },
            me: {
              charsPerSecond: 10,
              burstTyping: false,
            },
          },
          enableRealisticPauses: true,
          delayBefore: 0.5,
        }),
      ),
);
