import { defineEpisode } from "../authoring.js";

/**
 * Long-form v2 showcase that exercises the "creator v1" surface in one place:
 * - lockscreen bait + unlock
 * - screen recording indicator (Dynamic Island)
 * - heads-up notification banner (device-owned subject)
 * - app switching transitions (WhatsApp -> X -> iMessage -> lock again)
 * - keyboard typing + camera tracking keyboard (device-owned subject)
 * - exact app entity subjects (message bubbles, post cards, etc.)
 *
 * This is intentionally "a bit long" so creators can fork it as a base template.
 */
export default defineEpisode(
  {
    id: "v2-creator-series-showcase",
    title: "V2 Long: Device + Keyboard + Camera + Cross-App Banter (Baseline)",
    description:
      "One long canonical episode that showcases lockscreen -> unlock, recording indicator, heads-up notification banner, app switching, typed keyboard, and camera directing across WhatsApp, X, and iMessage.",
    category: "showcase",
    tags: [
      "v2",
      "device",
      "lockscreen",
      "unlock",
      "recording",
      "notification",
      "keyboard",
      "camera",
      "whatsapp",
      "x",
      "imessage",
    ],
    format: "1080x1920",
    fps: 30,
    duration: "auto",
  },
  (story) =>
    story
      .device("phone", "iphone16", {
        app: "app_whatsapp",
        locked: true,
        screenRecording: true,
        installedApps: ["app_whatsapp", "app_x", "app_imessage", "app_camera"],
        os: {
          time: new Date("2025-06-26T21:08:00Z"),
          battery: 62,
          network: "5G",
        },
      })
      .snapshot("app_whatsapp", "phone", {
        conversations: [
          {
            id: "wa_grp",
            name: "Receipts Committee",
            avatar: "/avatars/avatar-group.png",
            unreadCount: 9,
            type: "group",
            members: [
              { id: "me", name: "You" },
              { id: "rhea", name: "Rhea" },
              { id: "omar", name: "Omar" },
              { id: "tina", name: "Tina" },
              { id: "jay", name: "Jay" },
            ],
          },
          {
            id: "im_dm",
            name: "Mina",
            avatar: "/avatars/avatar-maya.jpg",
            unreadCount: 1,
          },
        ],
      })
      .background({ type: "image", src: "/backgrounds/cozy-bedroom.png" })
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
              createdAt: new Date("2025-06-26T21:38:00Z").getTime(),
              viewCount: 214000,
              shareCount: 4100,
              bookmarkCount: 18000,
            },
            {
              id: "tw_r1",
              authorId: "u_1",
              text: "DJ Cap back on the decks.",
              replyToId: "tw_op",
              createdAt: new Date("2025-06-26T21:39:00Z").getTime(),
              viewCount: 82000,
              shareCount: 1100,
              bookmarkCount: 3600,
            },
            {
              id: "tw_r2",
              authorId: "u_2",
              text: "Remix is crazy. That's just lying with reverb.",
              replyToId: "tw_op",
              createdAt: new Date("2025-06-26T21:40:00Z").getTime(),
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

      .overlay((ov) => {
        ov.at("0.0s").hook("Wake up. It started.", {
          durationFrames: 120,
          intensity: 0.95,
        });
        ov.at("14.0s").caption("The banner hits while you're mid-chat.", {
          durationFrames: 120,
        });
        ov.at("29.8s").caption("Now watch the banter thread.", {
          durationFrames: 120,
        });
        ov.at("58.0s").receipt("DM: Mina (do not panic)", {
          preset: "topLeft",
          durationFrames: 180,
        });
        ov.at("86.0s").cliffhanger("He tagged your mom.", {
          durationFrames: 180,
          intensity: 1.0,
        });
      })

      // ---------------------------------------------------------------------
      // DEVICE: lockscreen bait + deterministic unlock + transitions
      // ---------------------------------------------------------------------
      .deviceTrack("phone", (d) => {
        // Unlock into the app (transition is handled by device runtime)
        d.at("3.2s").unlock();

        // Open WhatsApp with manual transition
        d.at("3.8s").openApp("app_whatsapp", {
          transition: { durationFrames: 18, style: "platform-default" },
        });

        // Switch to X with manual transition
        d.at("28.0s").openApp("app_x", {
          transition: { durationFrames: 18, style: "platform-default" },
        });

        // Switch to iMessage with manual transition
        d.at("56.0s").openApp("app_imessage", {
          transition: { durationFrames: 18, style: "platform-default" },
        });

        // End: go home and lock on the final cliffhanger.
        d.at("82.0s").goHome({
          transition: { durationFrames: 14, style: "platform-default" },
        });
        d.at("84.0s").lock();
      })
      .notificationTrack("phone", (notifications) => {
        notifications.at("0.8s").deliver({
          id: "bait-wa",
          appId: "app_whatsapp",
          content: {
            title: "Receipts Committee",
            body: "Jay: no way you still defending him 💀",
          },
          category: "message",
          interruption: "timeSensitive",
          privacy: "private",
          threadId: "wa_grp",
        });
        notifications.at("14.0s").deliver({
          id: "heads-up-x",
          appId: "app_x",
          content: { title: "X", body: "Your name is trending." },
          category: "social",
          interruption: "timeSensitive",
          privacy: "public",
          threadId: "trending",
        });
        notifications.at("86.0s").deliver({
          id: "cliff-1",
          appId: "app_whatsapp",
          content: { title: "Mina", body: "He tagged your mom." },
          category: "message",
          interruption: "timeSensitive",
          privacy: "private",
          threadId: "wa_grp",
        });
      })

      // ---------------------------------------------------------------------
      // WHATSAPP: group banter pacing.
      // ---------------------------------------------------------------------
      .whatsapp("phone", "wa_grp", (wa) => {
        wa.switchTo("wa_grp", "0s");

        wa.at("5.0s").receive(
          "Rhea",
          "He posted a screenshot of the group chat.",
        );
        wa.at("6.0s").receive("Omar", "NOOOO 😭");
        wa.at("7.0s").receive("Tina", "Drop link.");

        wa.span("8.0s", "8.7s").typing("Jay");
        wa.at("8.8s").receive(
          "Jay",
          "He really thought he ate with that caption.",
        );

        wa.span("9.2s", "10.0s").typing("Rhea");
        wa.at("10.1s").receive("Rhea", "Caption is giving: 'I lie for sport'");

        // Creator POV send.
        wa.at("11.6s").send(
          "Stop. The audacity has a subscription plan now.",
          {},
        );

        wa.at("16.2s").receive("Omar", "subscription plan is CRAZY 😭");
        wa.at("19.0s").receive(
          "Tina",
          "Okay but X is already cooking you btw.",
        );
        wa.at("23.0s").receive("Rhea", "Open it. I need to see this thread.");
      })

      // ---------------------------------------------------------------------
      // X: post -> replies -> compose -> quote banter (typed)
      // ---------------------------------------------------------------------
      .x("phone", (x) => {
        x.at("30.0s").navigate("timeline");
        x.at("32.0s").navigate("tweet", { tweetId: "tw_op" });
        x.at("33.0s").viewTweet("tw_op");
        x.at("39.0s").navigate("compose");

        x.at("44.0s").postTweet({
          authorId: "u_me",
          text: "He said 'remix' like honesty is a playlist.",
          createdAt: new Date("2025-06-26T21:41:44Z").getTime(),
          viewCount: 1800,
          shareCount: 34,
          bookmarkCount: 120,
        });
        x.at("44.2s").navigate("timeline");
      })

      // ---------------------------------------------------------------------
      // iMessage: DM tension and reply.
      // ---------------------------------------------------------------------
      .imessage("phone", "im_dm", (im) => {
        im.at("58.0s").openConversation("im_dm");
        im.at("60.0s").receive(
          "Mina",
          "They’re quote-tweeting your messages now.",
        );
        im.at("62.0s").receive(
          "Mina",
          "Do NOT open the replies if you're fragile.",
        );

        // Reply beat.
        im.at("66.0s").send("Too late. I'm already opening them.", {});
        im.at("70.0s").receive("Mina", "Okay. Then at least screen record it.");
      }),
);
