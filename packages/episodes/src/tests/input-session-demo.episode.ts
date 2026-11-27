import { defineEpisode } from "../authoring.js";

export default defineEpisode(
  {
    id: "input-session-demo",
    title: "Input Session Demo",
    description:
      "Demonstrates explicit, field-scoped input sessions and submission.",
    category: "test",
    tags: ["keyboard", "input", "demo"],
    format: "1080x1920",
    fps: 30,
    duration: "15s",
  },
  (story) =>
    story
      .device("phone", "iphone16", { app: "app_whatsapp" })
      .snapshot("app_whatsapp", "phone", {
        conversations: [
          { id: "dm_sarah", name: "Sarah", avatar: "/avatars/sarah.jpg" },
        ],
      })
      .whatsapp("phone", "dm_sarah", (wa) => {
        wa.switchTo("dm_sarah", "0s");
        wa.at("1s").receive("Sarah", "Hey!");
        wa.at("6s").send("Hey back 👋");
      })
      .input("phone", "composer", {
        at: "2s",
        submitAt: "5.7s",
        until: "6s",
        locale: "en-US",
        script: [
          { type: "type", text: "Hey back ", cadence: { style: "natural" } },
          { type: "switchLayout", layout: "emoji" },
          { type: "type", text: "👋" },
        ],
        expectedFinalValue: "Hey back 👋",
        keyboard: { returnKey: "send", appearance: "light" },
      }),
);
