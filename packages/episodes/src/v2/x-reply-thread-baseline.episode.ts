import { defineEpisode } from "../authoring.js";

export default defineEpisode(
  {
    id: "v2-x-reply-thread-baseline",
    title: "V2 Baseline: X Banter Thread",
    description:
      "Baseline episode for post → replies → quote banter pacing. Uses typed compose, deterministic camera focus, and a clean narrative beat structure without extra boilerplate.",
    category: "showcase",
    tags: ["v2", "x", "banter", "thread", "compose", "keyboard", "camera"],
    format: "1080x1920",
    fps: 30,
    duration: "35s",
  },
  (story) =>
    story
      .device("phone", "iphone16", {
        app: "app_x",
        installedApps: ["app_x"],
        os: {
          time: new Date("2025-06-26T12:04:00Z"),
          battery: 76,
          network: "5G",
        },
      })
      .background({ type: "image", src: "/backgrounds/ambient-night.png" })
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
              followers: 3400,
              following: 240,
              verified: null,
            },
            {
              id: "u_op",
              name: "OP",
              handle: "op",
              followers: 98000,
              following: 600,
              verified: "blue",
            },
            {
              id: "u_1",
              name: "Rhea",
              handle: "rhea",
              followers: 12000,
              following: 980,
              verified: null,
            },
            {
              id: "u_2",
              name: "Omar",
              handle: "omar",
              followers: 8800,
              following: 420,
              verified: null,
            },
          ],
          tweets: [
            {
              id: "tw_op",
              authorId: "u_op",
              text: "I never lie. I just remix the truth.",
              createdAt: new Date("2025-06-26T12:01:00Z").getTime(),
              viewCount: 214000,
              shareCount: 4100,
              bookmarkCount: 18000,
            },
            {
              id: "tw_r1",
              authorId: "u_1",
              text: "DJ Cap back on the decks.",
              replyToId: "tw_op",
              createdAt: new Date("2025-06-26T12:02:00Z").getTime(),
              viewCount: 82000,
              shareCount: 1100,
              bookmarkCount: 3600,
            },
            {
              id: "tw_r2",
              authorId: "u_2",
              text: "Remix is crazy. That's just lying with reverb.",
              replyToId: "tw_op",
              createdAt: new Date("2025-06-26T12:03:00Z").getTime(),
              viewCount: 76000,
              shareCount: 900,
              bookmarkCount: 3100,
            },
          ],
          currentUserId: "u_me",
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
        x.at("4.0s").navigate("tweet", { tweetId: "tw_op" });

        // Creator enters compose and types a quote banter. (typed → keyboard events + draft sync)
        x.at("10.0s").navigate("compose");
        x.at("14.0s").postTweet({
          authorId: "u_me",
          text: "He said 'remix' like honesty is a playlist.",
          createdAt: new Date("2025-06-26T12:04:14Z").getTime(),
          viewCount: 1200,
          shareCount: 24,
          bookmarkCount: 80,
        });
        x.at("14.2s").navigate("timeline");
      }),
);
