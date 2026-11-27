# Authoring episodes in TypeScript

An episode is an editable timeline expressed as code. Import the canonical API from `@tokovo/episodes/authoring`. Declare the story once; Tokovo derives render metadata, app requirements, and automatic duration.

```ts
import { actor, defineEpisode } from "@tokovo/episodes/authoring";

const contact = actor("contact", { name: "Contact" });
const me = actor("me", { name: "Me" });

export default defineEpisode(
  {
    id: "arrival",
    title: "Arrival",
    clock: "2026-01-01T10:00:00Z",
  },
  (story) => {
    const conversation = story
      .phone("phone")
      .app("whatsapp")
      .chat({ with: contact, as: me });

    story.scene("conversation", (scene) => {
      scene.conversation(conversation, (chat) => {
        const question = chat.receive(contact, "Are you coming?");
        scene.frame(question);
        chat.reply("On my way.", question);
      });
    });
    story.scene("finish", (scene) => scene.wait("1s"));
  },
);
```

The checked-in `packages/episodes/src/test/new-dx-test.episode.ts` exercises this flow with captions too. For a complete two-phone, three-app story with media, reactions, notifications, and a call, read `packages/episodes/src/stories/the-last-approval.episode.ts`. Register a new episode in the appropriate catalog before previewing it by ID.

## Timing

Scenes follow the previous scene unless their options specify `at`. Messages advance through typing (where supported), submission, settling, and a reading hold. Duration defaults to `auto`. The default output is 1080×1920 at 30fps; select `format` or override `fps` explicitly.

```ts
story.scene(
  "precise",
  (scene) => {
    scene.conversation(conversation, (chat) => {
      chat.send("Ready.", {
        at: "1s",
        submitAt: "3s",
        typing: { duration: "2s", style: "fast" },
        hold: "1s",
      });
    });
  },
  { at: "5s", duration: "6s" },
);
```

`at` is the action start in scene-local time. `submitAt` pins submission. A pin that cannot fit the required typing fails; it is never silently moved. Exact typing budgets must fit the input operations and focus lead.

Seconds and milliseconds use strings (`'1.5s'`, `'500ms'`). Numbers are frames; use exported `frames(45)` to make that intent obvious. The parser rejects malformed or non-finite values. Negative offsets are meaningful only where the resulting action remains in bounds.

Episode defaults are overridden by scene defaults and then action options:

```ts
pacing: {
  typing: 'auto',
  hold: 'auto',
  wordsPerMinute: 240,
  minHold: '600ms',
  maxHold: '5s',
  settle: '150ms',
}
```

Set `typing: false` to omit visible typing; set `hold: 0` for no reading delay. Structured typing is supported by WhatsApp, X, and iMessage. Other conversation adapters still receive automatic reading holds; requesting unsupported structured typing fails.

Fixed episode and scene durations must contain reserved sequential work. They do not stretch dialogue or truncate it to fit. Advanced absolute tracks retain their explicit timing, so declare the end of any opaque media/custom effect with `story.extendTo(...)`.

## Parallel work and reusable sequences

```ts
story.scene("two-phones", (scene) => {
  scene.parallel(
    (left) =>
      left.conversation(leftChat, (chat) => chat.receive(contact, "Ready?")),
    (right) => right.conversation(rightChat, (chat) => chat.send("Ready.")),
  );
  scene.wait("1s"); // Starts after the longer branch.
});
```

Different devices are not implicitly parallel. Use ordinary TypeScript functions to reuse sequences, pass conversations/actors as arguments, and return handles. Scene IDs must be unique after normalization; explicit message IDs are useful for stable external references.

## Action references

A message or post exposes `start`, `submitted`, `visible`, `settled`, and `end`. References carry episode ownership and absolute frame positions; passing a reference into a scene preserves that absolute meaning.

```ts
scene.after(message.settled, "300ms");
scene.caption("A revelation", { at: message.visible, duration: "2s" });
scene.frame(message, { duration: "1s", frame: { targetFill: 0.6 } });
```

Conversation replies reject handles from another device, app, episode, or conversation, including `replyTo` passed directly to `send` or `receive`. Quoted message replies are supported by WhatsApp, X, iMessage, and Teams; the other conversation adapters reject them instead of silently dropping the quote. All seven conversation apps provide message entity camera targets that preserve identity after later messages arrive. Instagram, LinkedIn, and Snapchat share message geometry between their headless layouts and rendered views, including wrapping and scrolling. A target must still be visible when framed. Concurrent automatic focus requests fail with both shot names and their conflicting frame ranges.

## Devices and apps

`story.phone(id, options)` declares a device and returns its context. The default profile is `iphone16` and the initial app is WhatsApp. Options include `profile`, `app`, appearance, OS state, lock state, and installed apps.

`phone.app(name).chat({ with: contact, as: me })` creates the conversation, participants, account, and initial view. All seven conversation apps support it. Use `with: [contact, reviewer]` for groups; `title` and `id` are optional. Generated IDs depend on participant identities. To create multiple conversations with the same people, supply distinct IDs. Duplicate declarations fail; use `.chat('existing-id', me)` to bind existing history.

The first declaration selects its chat unless an explicit view already exists. `open: false` keeps the app's default view; `open: true` selects a later declaration. Existing messages, users, and other conversations are preserved. For X, Instagram, LinkedIn, and Teams, declarations also enforce the seeded account identity.

`phone.app(name).seed(data).view(data)` uses app-owned TypeScript types and automatically supplies the bootstrap version. Supported typed contexts: WhatsApp, X, iMessage, Instagram, LinkedIn, Snapchat, and Teams. X's embedded schema version is also supplied automatically. Social-app conversations require an actor: `phone.app('x').chat('thread-id', currentActor)`.

Seeding and selecting an initial view do not animate navigation. `chat.open()` authors visible navigation. Full snapshots and app tracks remain available for detailed feeds/history and app-specific actions.

Story clock strings must include a timezone. The clock drives default phone time and high-level authored timestamps; explicit device clocks and event timestamps remain available for intentional differences.

## Media and reactions

```ts
const proof = chat.receiveMedia(
  producer,
  {
    kind: "image",
    url: "/media/launch-board.svg",
  },
  { hold: "3s" },
);
scene.frame(proof);
chat.react(proof, { tapback: "exclamation" }); // iMessage
chat.reply("Please correct this version.", proof);
```

`sendMedia` and `receiveMedia` accept image/video data and return ordinary message handles. Their action options support `at`, `after`, `hold`, and an explicit `id`. A declared video `duration` is in seconds and supplies the default hold; an explicit `hold` wins. Video without a duration requires an explicit hold; media duration is not probed during replay. Snapchat media arrives unopened: `scene.frame(chat.viewMedia(snap))` opens the saved media handle, holds it for its declared duration (or three seconds for an image), then returns to the conversation. `viewMedia` currently supports Snapchat; WhatsApp/iMessage media displays inline.

| Capability             | Supported adapters                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| Image/video messages   | WhatsApp, iMessage, Snapchat                                                                    |
| Message reactions      | WhatsApp `{ emoji: '👍' }`; iMessage `{ tapback: 'heart' }` and the other native tapback values |
| Post reactions         | `social.react(post)`: Instagram/X likes; LinkedIn's native reaction values                      |
| Image posts            | `social.post(text, { mediaUrl })`: Instagram, LinkedIn, X                                       |
| Message entity framing | WhatsApp, X, iMessage, Teams, Instagram, LinkedIn, Snapchat                                     |

Reactions verify handle ownership and reject placement before the target exists. Autocomplete and TypeScript expose only supported operations, including after chaining. Runtime guards also reject unsupported operations from JavaScript or forged input. For app-specific attachment types such as contact cards, polls, or stickers, use the app's detailed track API.

## Notifications, app switching, and calls

Use phone/app contexts instead of repeating device IDs and app IDs. Enable native notification surfaces on the phone with `{ notificationUX: 'native' }`.

```ts
const conversation = messages.chat("approval", currentActor);
const notification = scene.notify(conversation, {
  content: { title: "Producer", body: "The corrected proof is ready." },
  hold: "2s",
  foregroundBehavior: "present",
});
scene.frame(notification);
scene.tap(notification);
scene.open(messages);

const call = scene.call(personalPhone, producer, {
  ring: "2s",
  duration: "4s",
  video: false,
});
scene.frame(call);
scene.caption("Approved.", { at: call.answered, duration: "2s" });
```

Notification targets can be a phone app or a conversation. Conversation targets supply the thread identity, and the existing app-owned notification adapter determines tap navigation. Advanced intent fields, including explicit actions and inline-reply targets, remain available. `scene.interact(notification, { type: 'reply', replyText: 'Approved.' })` uses that declared reply action. References from another episode and interactions before delivery fail.

`scene.call` schedules an incoming system call, answer, and hang-up. Ring and conversation durations must be positive; overlapping calls on one phone fail. `answered` and `ended` refer to actual call events; `end` also includes the settling interval. Calls and notifications frame the owning device, keeping its system surface in context. Notification and call helpers advance the scene cursor; use `parallel` for simultaneous dialogue on another device.

## Camera, voice, and advanced controls

```ts
scene.frame(personal, { duration: "2s" });
scene.frame([personal, work], { at: "2s", duration: "3s" });
scene.frame(notification, { context: [work] });
```

Phone/group framing uses semantic device bodies and requires a duration. Action handles inherit their visible-to-end interval. `context` keeps additional phones fully visible while focusing the action. Framing reserves time without moving the dialogue cursor; `at` is scene-local. Overlapping focus intervals fail. For sequential direction without dialogue, advance explicitly with `scene.wait(...)`.

`scene.frame(handle)` uses the default staged camera plan. `story.direct(camera => ...)` exposes the existing plan builder while inheriting episode fps, duration, stage, and output `portrait-main`. Full `story.cinematics(program)` supports custom stage layouts, multiple outputs, rigs, lenses, plan families, and variants. Choose either direct/default staging or a complete cinematics program for an episode.

```ts
const end = scene.voice(preparedScript, "line-1", {
  at: message.visible,
  speed: 1,
  volume: 0.8,
});
scene.after(end, "300ms");
```

Voice timing uses the prepared segment's actual length and playback speed. Repeated calls append to the same prepared script schedule. An episode's voice track uses one prepared script manifest; use existing audio tracks for other assets. Voice generation and asset preparation stay outside deterministic replay.

Scene-local advanced tracks include app tracks, audio, overlays, OS state, and device actions. Episode-level controls also expose notifications, structured input, hands, backgrounds, and full cinematics. Specialized features remain in their app/device packages. All actions emitted through a scene track share its time offset, including direct navigation conveniences.

The automatic end includes scheduled scenes, input sessions, finite overlay durations, hand cues, and prepared voice segments. Fixed durations reject declared work that would be truncated. Section and background-music span ends are exclusive boundaries, so a span ending at the episode end needs no extra frame. Unknown audio/media lengths require an authored span or explicit end reservation. Camera shots supplied through advanced `direct` must fit the resolved duration.

## Inspect and validate

An authored definition exposes `inspect()` with scene/action start, reveal, end, and whether action placement is automatic or pinned. `build()` returns deterministic frame-based IR; `config` is derived from it. Build callbacks must remain pure.

```bash
mise exec -- pnpm --filter @tokovo/episodes validate src/test/new-dx-test.episode.ts --schedule --json
mise exec -- pnpm validate
TOKOVO_EPISODE_CATALOG_PROFILE=showcase EPISODE_ID=new-dx-test mise exec -- pnpm --filter video-runner render:fast
```

The CLI loads a checked-in episode module and validates the actual rendering compiler path. Modules are trusted executable TypeScript, not an upload format for untrusted code. Runtime plugins, assets, and semantic subjects must be present explicitly.

The old `{ meta, config, build }` definition syntax and `@tokovo/episodes/code-first-episode` export are removed. Existing repository definitions have been migrated. Internal track builders remain engine primitives; new episodes use `defineEpisode(options, story => ...)`.

Preview exports, production exports, and deterministic pixel probes reject browser errors and image/video/audio loading failures, even if the renderer returns a file. Matching broken frames cannot pass verification. Fix the reported asset or app error before retrying.

## Explain the resolved timeline

```bash
mise exec -- pnpm --filter @tokovo/episodes validate src/stories/after-hours-1.episode.ts --schedule
# Add --json for structured agent output.
```

`episode.inspect()` records each action's typing, waiting for a submission pin, settling, and reading frames. These sum to the action's duration. Reasons distinguish natural cadence from a duration override, the word-count reading estimate and its min/max clamp, and explicit holds. Camera, caption, prepared voice, and detailed audio entries show their reserved intervals. Scene entries explain whether their end follows the longest branch/tail or a fixed duration. Reading time is an editable heuristic.

Camera and caption intervals reserve time without advancing dialogue; voice advances the sequence. Finite detailed track events—including audio fades—reserve their complete duration. Audio one-shots with no declared duration remain cues: the audio director resolves their samples, and authors must reserve any required audible tail explicitly. Inspection does not pretend to know undeclared media lengths.

## Reuse a show with ordinary functions

The three registered `after-hours-1`, `after-hours-2`, and `after-hours-3` stories share `stories/after-hours.ts`: a cast, a typed episode parameter object, and a setup function returning two phones and their bound conversations. Previous decisions are seeded as read iMessage history. Each episode checks evidence through a different app, then returns to the same desk conversation.

Edit `response`, `evidence`, or `verdict` in the parameter data; typing, reading, later scenes, and camera references move together. To make another show, copy this ordinary TypeScript pattern. No series registry, inheritance system, or separate template language is needed.

Detailed app timestamp overrides retain their app contracts: LinkedIn `createdAt` is a frame position, while Instagram/X use epoch milliseconds. The high-level DSL supplies these automatically. LinkedIn relative labels use the episode FPS rather than accelerated virtual minutes.

## Preview a scene or action range

Build the workspace after changing authoring code, then select by the IDs in the resolved schedule:

```bash
mise exec -- pnpm build:video
mise exec -- pnpm --filter @tokovo/render-service preview --episode after-hours-1 --list
mise exec -- pnpm --filter @tokovo/render-service preview --episode after-hours-1 --scene evidence
mise exec -- pnpm --filter @tokovo/render-service preview --episode after-hours-1 --from briefing/briefing-message-2 --to evidence/evidence-message-1
```

Omit `--to` to preview one action. Give messages explicit `id` options when you want stable selectors as dialogue changes. Action selectors use `scene/action`; camera entries with the same action ID do not override the action's own interval. Use the scene selector to include its reserved camera tail. Unknown, ambiguous, reversed, and empty selections fail with a diagnostic. `--dry-run` prints the resolved frame range without rendering.

Previews use the existing `fast-preview` profile and write local artifacts under `out/renders`; they never upload to configured artifact storage. They render only the selected source frames, while retaining the complete prepared episode for replay. Earlier history, automatic typing, notifications, audio, camera transitions, and the story clock therefore retain their original timing. Scene/action ends are exclusive; the reported render range is inclusive. Metadata records `sourceFrameRange`, so preview frame zero can be traced to the original episode frame. For example, `evidence` exports source frames **251–410**, not a newly timed episode starting at zero.

## Explain a frame and jump to its authoring

```bash
mise exec -- pnpm --filter @tokovo/render-service inspect --episode after-hours-1 --frame 365
mise exec -- pnpm --filter @tokovo/render-service inspect --episode after-hours-1 --frame 100 --json
mise exec -- pnpm --filter @tokovo/render-service inspect --episode after-hours-1 --frame 365 --report /tmp/frame.md
```

Always pass an original source frame, including when inspecting a cropped preview. `--camera-plan` and `--output` select a prepared camera plan/output; defaults match rendering. The Markdown report contains local source links; JSON provides structured file, line, and column locations for agents and tooling. Shared TypeScript episode helpers retain their own call locations. The package scripts enable Node source maps so built JavaScript links back to TypeScript.

The inspector uses the same replay, app layouts, input projection, stage projection, camera evaluation, and tracking preparation as rendering. It reports active authoring intervals, entity regions intersecting the app viewport/thread and selected camera output, related runtime events and seeded-history sources, keyboard drafts, camera decisions, voice segments, audio state, and sound/input/notification triggers. Related entity events are matched by explicit payload identifiers, not message text. Geometry is not a pixel-occlusion test: foreground overlays, overlapping devices and nonlinear lens effects can obscure a reported region.

Audio state includes runtime-retained cues; a cue without an authored duration may already have reached the end of its media asset. Input and notification triggers are listed at their trigger frame. Compiler-generated work without a captured author call is marked source unavailable rather than assigned an inferred location. Complete custom cinematics link to the `story.cinematics(...)` declaration; direct shots and convenience framing link to their author calls.

Source capture is opt-in through `episode.diagnose(captureSource)`. Its IR equals a normal `build()`, while locations and declaration maps live only in the diagnostic result. Normal `inspect()`, render inputs, cache signatures, and pixels do not contain machine-specific file paths.
