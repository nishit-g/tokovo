import { defineEpisode } from "../authoring.js";

export default defineEpisode(
  {
    id: "v2-device-baseline",
    title: "V2 Baseline: Device Realism (Lockscreen → Unlock → App Switch)",
    description:
      "Baseline episode for future authoring: lockscreen notification, deterministic unlock, screen recording indicator, app open transition, and keyboard typing.",
    category: "showcase",
    tags: [
      "v2",
      "device",
      "lockscreen",
      "unlock",
      "recording",
      "keyboard",
      "transition",
    ],
    format: "1080x1920",
    fps: 30,
    duration: "24s",
  },
  (story) =>
    story
      .device("phone", "iphone16", {
        app: "app_whatsapp",
        locked: true,
        screenRecording: true,
        installedApps: ["app_whatsapp", "app_x", "app_camera"],
        os: {
          time: new Date("2025-06-26T09:41:00Z"),
          battery: 81,
          network: "5G",
        },
      })
      .snapshot("app_whatsapp", "phone", {
        conversations: [
          { id: "dm_bait", name: "Mina", avatar: "/avatars/avatar-maya.jpg" },
        ],
      })
      .background({ type: "image", src: "/backgrounds/cozy-bedroom.png" })
      .deviceTrack("phone", (d) => {
        d.at("2.6s").unlock();
        d.at("3.4s").openApp("app_whatsapp", {
          transition: { durationFrames: 18, style: "platform-default" },
        });
      })
      .notificationTrack("phone", (notifications) => {
        notifications.at("0.6s").deliver({
          id: "n1",
          appId: "app_whatsapp",
          content: { title: "Mina", body: "Wake up. It started." },
          category: "message",
          interruption: "timeSensitive",
          privacy: "private",
          threadId: "dm_bait",
        });
      })
      .whatsapp("phone", "dm_bait", (wa) => {
        wa.switchTo("dm_bait", "0s");
        wa.at("4.2s").receive("Mina", "He posted a screenshot.");
        wa.at("5.3s").receive("Mina", "You're trending.");
        wa.at("7.0s").send("Link.", {});
        wa.at("9.0s").receive("Mina", "Switching you to X.");
      })
      .deviceTrack("phone", (d) => {
        d.at("11.2s").openApp("app_x", {
          transition: { durationFrames: 18, style: "platform-default" },
        });
      })
      .snapshot(
        "app_x",
        "phone",
        {
          schemaVersion: 2,
          users: [
            {
              id: "u_me",
              name: "Me",
              handle: "me",
              followers: 2100,
              following: 120,
              verified: null,
            },
            {
              id: "u_him",
              name: "Him",
              handle: "him",
              followers: 54000,
              following: 500,
              verified: "blue",
            },
          ],
          tweets: [
            {
              id: "tw_1",
              authorId: "u_him",
              text: "Receipts at 10.",
              createdAt: new Date("2025-06-26T09:39:00Z").getTime(),
              viewCount: 84000,
              shareCount: 1400,
              bookmarkCount: 5200,
            },
          ],
        },
        { version: 2 },
      )
      .view(
        "app_x",
        "phone",
        { schemaVersion: 2, screen: "timeline" },
        { version: 2 },
      )
      .x("phone", (x) => {
        x.at("12.0s").navigate("timeline");
        x.at("13.2s").navigate("tweet", { tweetId: "tw_1" });
      }),
);
