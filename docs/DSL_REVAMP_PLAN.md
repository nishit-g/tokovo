# DSL revamp: audit and implementation plan

Status: the canonical DSL and first capability expansion passed the complete release gate. The earlier raster issue below was resolved by deterministic signal-icon paths, without increased tolerances. The current increment adds iMessage input, exact message targets for all seven chat apps, timeline explanations, and a three-part reusable series; its verification is recorded at the end. The audit below preserves the original findings.

Implemented: a single canonical definition, typed phone/app bootstrap, sequential automatic timing, parallel branches, precise pins, action phase references, shared time parsing, camera/caption/voice integration, schedule inspection, canonical module validation, and migration of 69 definition files producing 70 registered episodes. See [Authoring](AUTHORING.md) for the executable API and its exact capabilities.

Current limits are explicit: structured typing is available for WhatsApp/X/iMessage; exact message entity framing supports all seven chat apps. Message media supports WhatsApp/iMessage/Snapchat, message reactions support WhatsApp/iMessage, and social reactions support X/Instagram/LinkedIn. Bound notifications, app navigation, and native calls expose automatic timing and action phases. Other capabilities retain app-specific track controls. Unknown media/audio tails need explicit end reservations. Custom multi-output cinematics still use their full program declaration. Additional adapters remain follow-up work; this does not claim every proposed convenience below is implemented.

Decision: clean break; the old public code-first builder export and nested definition syntax are removed.

## Earlier verification checkpoint

- All 839 package tests pass with `pnpm test --concurrency=1`; solution typechecking, lint, both hard-cut policies, and validation of all 70 episodes pass. The release gate now serializes package tasks because concurrent builds caused the existing wall-clock performance checks to exceed their unchanged budgets.
- Documentation verification and the render-service smoke export pass. The automatic-conversation example was exported to MP4 and visually reviewed.
- Across the browser-probe batches, 51 of 53 probes passed. OS-surface frames 1350 and 1650 remain unresolved: independent captures or golden comparisons differ by 30 pixels, with maximum channel delta 9. The frame-1650 difference is confined to the cellular signal icon. WhatsApp frame 915 also failed once and passed its isolated retry. No raster tolerances were increased for the DSL revamp; the full release gate is not green.
- The stricter duration check exposed a truncated ending in `v2-creator-series-showcase`. Its duration is now automatic: 92 seconds, allowing the six-second closing overlay at 86 seconds to finish. Background-music and section ends remain exclusive boundaries.
- Reply ownership is checked for `reply()`, `send({ replyTo })`, and `receive(..., { replyTo })`. Unsupported quoted replies fail explicitly instead of losing their quote.

## Main finding

Tokovo has substantial rendering capabilities. The authoring problem is fragmentation: episode metadata, app state, narrative timing, typing, camera, voice, and device actions each require separate coordination. More convenience methods alone will not resolve this.

Build one coherent TypeScript authoring surface with automatic scheduling, explicit timing constraints, typed device/app contexts, and reusable action handles. Lower it into the existing frame-based IR and compiler. Preserve deterministic replay and advanced controls.

## What is already here

- Actors, casts, scenes, conversation/social helpers, and message/post handles: `packages/episodes/src/creator-language.ts`.
- App builders and automatic keyboard-duration estimation for WhatsApp/X semantic input: `packages/episodes/src/code-first-episode.ts`.
- Device, OS, notification, input, audio, voice, overlay, and hand-performance tracks: `packages/dsl/src/v2/`.
- Semantic camera subjects, rigs, lenses, modifiers, plan families, and default staging: `packages/dsl/src/v2/cinematics.ts`, `cinematic-plan-family.ts`, and `default-cinematics.ts`.
- Typed app snapshots, initial views, bootstrap validation, and plugin-owned semantics in app packages.
- Voice segment manifests, optional alignment, sequential playback, generated character audio, and voice ducking in the voice, blurb-voice, and composition packages.
- Workspace preparation/validation, deterministic replay tests, browser probes, and render goldens.

Reuse these. The necessary new mechanism is a bounded scheduling pass for unresolved author intent, not another renderer or a general workflow engine.

## Concrete problems found

| Finding                                                    | Evidence and consequence                                                                                                                                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timing/configuration is repeated                           | `defineEpisode` config contains format/duration/apps while the inner `episode` builder separately accepts ID/fps/duration. Camera programs also take fps/duration. These values can disagree.               |
| High-level conversations are not automatically sequential  | `SceneConversation.send/receive` only advance the cursor when `hold` is supplied. Consecutive calls otherwise emit at the same frame.                                                                       |
| Scene-local timing is inconsistent                         | `scopeTrack` offsets only `at` and `span`. A probe inside a scene starting at 5s emitted `at('1s').send(...)` at frame 180 but `openChatList('1s')` at frame 30, at 30fps.                                  |
| Time parsing is permissive and duplicated                  | The shared parser accepts `1garbages` as 30 frames and `90oops` as 2700 frames at 30fps. Several builders bypass rounding for numeric input.                                                                |
| One voice helper misreads milliseconds                     | An executable probe of `VoiceTrackBuilder.at('500ms')` produced frame 15000 at 30fps because its seconds check runs before its milliseconds check. This finding concerns that helper, not every voice path. |
| Generic message helpers omit input controls                | `ConversationMessageOptions` has holds/replies but not the structured input options available through lower-level WhatsApp/X APIs.                                                                          |
| Automatic typing still requires manual send placement      | The code-first input integration estimates typing, then works backward from a specified submit frame; an early send can fail with negative start time.                                                      |
| Handles have unequal precision                             | WhatsApp/X can target exact entities; several other app handles resolve to subjects such as latest message or focused post. A saved handle can therefore focus different content later.                     |
| Handle ownership is incomplete                             | Conversation reply checks app/device but does not check conversation identity.                                                                                                                              |
| Scene safety checks are incomplete                         | Cursor bounds do not establish that every directly emitted event or effect tail fits the scene. Some `span` methods ignore their end argument.                                                              |
| Story time is disconnected from phone time                 | `SceneBuilder.epochAt` uses a fixed January 2026 epoch, independently of the declared device clock.                                                                                                         |
| Setup types are erased at a common boundary                | Base `snapshot` and `view` accept `unknown` although app-owned types exist. Authors also repeat schema versions and app IDs.                                                                                |
| Extension wiring is centralized                            | The code-first builder and creator language enumerate built-in apps. Existing plugin contracts should own app-specific authoring behavior instead.                                                          |
| Validation entry points describe different representations | Workspace validation prepares current track IR; the exported dry-run module operates on the older episode schema. A new authoring check must resolve and validate the actual canonical definition.          |

The offset, malformed-time, and voice-milliseconds observations were reproduced with temporary executable probes. Other findings above come from source inspection. These bugs are recorded, not fixed, in this planning pass.

## 1. Timing contract — first priority

### Defaults and overrides

Use automatic timing by default. Built-in defaults are overridden by episode defaults, then scene defaults, then action options. Resolve actor-specific typing characteristics separately; an action override still wins. Specify how nested options merge and distinguish omitted values, explicit `auto`, and disabled effects.

| Concern            | Automatic behavior                                                      | Explicit control                                                                   |
| ------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Outgoing message   | Focus/composer readiness, typing, submit, visual settling, reading hold | Start or submit pin; typing style/duration; corrections; hold; skip visible typing |
| Incoming message   | Reveal/settle/read timing                                               | Reveal pin; incoming typing indicator; delivery/read behavior; hold                |
| Scene              | Start after the previous sequential scene; end after its required work  | Absolute start; dependency; minimum hold; fixed duration                           |
| Parallel sequences | Independent cursors; join at the latest end                             | Explicit dependencies and overlap policy                                           |
| Camera             | Conservative framing and transition defaults                            | Target, transition, hold, framing, lens, rig, motion, output                       |
| Voice/media        | Use prepared asset duration and playback speed                          | Trim, playback rate, start phase, deliberate overlap                               |
| Episode            | End after narrative completion and required finite tails                | Fixed end with validation; explicit final hold                                     |

### Rules that must be unambiguous

- Sequence is the default. Concurrency must be authored explicitly; different devices do not automatically mean simultaneous events.
- Actions expose applicable phases: `start`, `submitted`, `visible`, `settled`, and `end`. `end` means the end of the action's scheduled block, including its hold; instant actions may have equal phase times. Do not expose meaningless phases for unsupported actions.
- Prefer references such as “focus this message when it becomes visible” and “reply 300ms after it settles” over copied timestamps.
- `at` must have one meaning: action start in the containing scene's local timeline. Use explicit phase-specific pins for submit/reveal and an explicit global-time operation. Do not silently change meaning by action type.
- A pin is a constraint, not a hint. Explain conflicts instead of silently shifting pinned actions, shortening audio, dropping keystrokes, or compressing everything.
- Exact duration fitting is separate from `auto`: initially validate fixed duration and pad short stories. A later fit mode may adjust only declared flexible gaps within bounds; never build an arbitrary constraint optimizer first.
- Compute read holds from configurable text/language heuristics with minimum/maximum bounds. These estimates are editable pacing defaults, not promises of comprehension.
- Avoid double-counting simultaneous reading, voice, and camera movement: authors can place them in the same block; its duration is the maximum required end, not always the sum.
- Include keyboard dismissal, app transitions, finite audio tails, and camera settling in end calculations. Background loops use a resolved scene/episode end and must not create circular duration dependencies.
- Use one strict parser for seconds/milliseconds and an explicit `frames(n)` representation. Reject malformed strings, non-finite values, invalid fps, and impossible ranges; allow signed offsets only where defined.
- Resolve time consistently and round at defined boundaries so repeated small intervals do not accumulate unintended frame drift.
- Seed any timing variation. Resolve schedules before playback; replay never depends on network calls, wall-clock time, or runtime randomness.
- Validate repeated builds for purity: same definition and seed produce the same schedule, IDs, and IR.

## 2. One episode declaration

- Declare ID, title, output format/fps, seed, story clock, pacing, and duration policy once.
- Infer required apps from declared state and actions, including notification destinations. Resolve them against explicit registered plugins; missing registrations remain errors.
- Derive render metadata and duration from the resolved program rather than copying fields into an outer wrapper.
- Keep one documented public authoring import path. Retain advanced controls as part of that surface, not a competing DSL.

## 3. Typed devices, actors, and app setup

- Bind app operations to a declared device once; stop passing string device IDs through every call.
- Connect actor identities, avatars, handles, and current-user roles to each app without duplicating people across snapshots.
- Offer small typed helpers for contacts, conversations, existing history, feeds, and initial screens. Reuse app bootstrap contracts for full advanced snapshots.
- Infer internal schema versions from the selected contract. Validate missing participants, duplicate IDs, mismatched current users, and invalid starting views early.
- Decide navigation explicitly: selecting a conversation for authoring must not unexpectedly animate navigation. Provide a predictable visible `open` action and a distinct initial-view declaration.
- Derive visible app timestamps from an explicit episode clock/timezone, with intentional per-device overrides where a story needs them.

## 4. App capabilities without flattening the apps

- Make common message/reply/reaction/media operations feel consistent where supported.
- Keep app-specific features discoverable: polls, stories, tapbacks, audio messages, cards, threaded conversations, composer modes, and other existing operations.
- Unsupported operations should fail at the type or validation boundary, never silently approximate another feature.
- Let each app own its typed authoring helpers, durations, bootstrap rules, and semantic targets. Extend existing plugin contracts only where a demonstrated gap requires it.
- New app support should not require another central switch for every narrative operation.

## 5. Action handles as the connection between systems

- Return typed handles for messages, posts, notifications, input sessions, calls, and other addressable actions.
- Include episode/device/app/conversation ownership and supported timing phases.
- Use the same handle for reply, reaction, camera focus, overlay attachment, sound sync, and dependencies.
- Exact entity targeting must remain exact after later messages arrive. If an app cannot supply that anchor, report the limitation rather than pretending a latest-message subject is equivalent.
- Use deterministic, collision-checked scoped IDs. Permit explicit stable IDs for external references and tests; do not promise index-based generated IDs survive arbitrary insertions.

## 6. Camera direction

- Stage declared devices from output format and a small set of useful layouts: single, pair, grid, and explicit placement.
- Provide direct focus/follow/reveal/group framing against devices and handles, with transition and hold controls.
- Reuse existing cinematic plan families, lenses, rigs, modifiers, composition guards, and travel controls.
- Automatic direction should be conservative; it must not zoom on every message or switch devices unexpectedly. Narrative emphasis stays authorable.
- Detect competing camera instructions per output; permit intentional transitions instead of last-write-wins ambiguity.
- Preserve independent camera plans/variants and camera-independent story preparation/caching.

## 7. Keyboard, touch, notifications, and OS actions

- Route high-level typing through the existing structured input system: graphemes, locale/IME, correction, selection, submit, and blur remain available.
- Bring input options into the high-level conversation API where each app supports them.
- Synchronize optional hands/touches with resolved actions rather than a second manually aligned timeline.
- Give unlock, app switch, home, incoming call, answer, recording, and notification actions consistent scheduling/handle semantics.
- Connect notification delivery, tap destination, inline reply input, and submission through typed references.
- Check resource conflicts: two input sessions cannot own the same field at once; exclusive app/OS transitions need clear ownership. Background arrivals should remain possible without forcing foreground navigation.

## 8. Audio, voice, media, and overlays

- Attach sounds/voice/captions to action phases. Reuse existing app audio rules and voice ducking with explicit mute/volume/override controls.
- Use prepared segment durations and alignment where available; do not fabricate word alignment when a manifest only contains segment timing.
- Reconcile voice speed, captions, and action duration. Preserve natural overlap through explicit parallel blocks.
- Provide typed asset references and collect required assets during preparation; validate existence, duration metadata, and stale generated manifests before expensive rendering.
- Generation remains a separate cached preparation step. Missing voice/media must be explained before rendering, not generated unpredictably during frame evaluation.
- Allow overlays/backgrounds/performers to follow scene duration or a handle, with explicit entrance, exit, and layering controls.
- Keep asset licensing/provenance requirements for anything bundled; this revamp needs no new media assets by itself.

## 9. Reuse and variants

- Make ordinary TypeScript functions the primary reusable scene/sequence mechanism. Parameters in, handles/results out.
- Give each invocation scoped IDs and a predictable returned duration/end dependency.
- Reuse cast/app setup through normal values and functions; avoid a new inheritance/configuration language.
- Support text/media/theme/output variants through the same definitions and rerun scheduling when content changes.
- Preserve Unicode, emoji, RTL, and locale-sensitive timing/layout behavior. Do not ship an entire localization management platform as part of the DSL.

## 10. Diagnostics and authoring feedback

- Extend the real canonical validation path with schedule inspection: scene/action, start/end, phase times, automatic versus pinned, and why each duration was chosen.
- Errors should name the authored scene/action and relevant device/app, plus the conflicting constraint or missing asset/anchor.
- Report cycles, out-of-bounds tails, conflicting focus/input, cross-conversation handles, missing plugins, and invalid bootstrap state before rendering.
- Preserve source context through lowering where practical; source labels are useful even without a new source-map framework.
- Make scene/marker preview straightforward in existing tooling. Start with readable CLI output and the existing preview surface; a new editor is not required.
- Add short canonical examples for first chat, custom typing, two phones in parallel, voice, camera, and an advanced app operation.
- Update public docs, templates, and the Tokovo DSL skill together; current skill examples include older camera conventions.

## Implementation order

1. Freeze the timing semantics with small executable examples. Capture current canonical episode outputs before touching authoring code; a baseline of 70 registered episodes was captured during this audit.
2. Unify time parsing, configuration, deterministic scheduling, phase references, and conflict diagnostics. First vertical slice: one-device conversation with auto timing, exact pins, and an explicit parallel block.
3. Integrate typed devices/app setup and action handles, then bring every existing app/device/camera/audio feature through the same context. Keep app-owned semantics in app packages.
4. Migrate the repository's episode definitions and camera integrations. The inspected inventory has 69 definition source files yielding 70 registered episodes. Preserve authored timing explicitly during structural migration; adopt new automatic pacing intentionally afterward.
5. Remove superseded public entry points and update package exports, examples, docs, and skill guidance. Do not leave a second recommended authoring path.
6. Verify all registered episodes and representative renders. Add advanced conveniences only where migrated episodes demonstrate repeated friction.

## Acceptance checks

- A basic conversation requires no manual frame arithmetic, copied duration, raw app instance ID, or schema version.
- The same story can mix automatic timing and precise phase pins without hidden movement of pinned actions.
- Sequential and parallel duration resolution works at 24/30/60fps, including fractional seconds, effect tails, padding, and deliberate overlap.
- Invalid timing, scene offsets, Unicode input, voice speed, and same-frame declaration order have regression coverage.
- Handles retain entity identity and reject wrong conversation/device/episode usage.
- Repeated builds and different frame access orders preserve deterministic state/render behavior.
- Each existing app's unique operations remain accessible, with capability limits explicit.
- Migration differences in IR are explained; unchanged scenes retain behavior, while intentional pacing changes receive separate review.
- Run solution type checking, DSL/compiler/episode tests, episode validation, relevant deterministic browser/golden checks, docs build, and the release gate before calling implementation complete.

## Deliberately outside this first revamp

No new text parser, standalone visual editor, general constraint solver, AI director that invents narrative intent, plugin marketplace, or runtime rewrite. Existing TypeScript, app contracts, cinematic programs, prepared assets, and deterministic IR cover the necessary foundation.

## Demanding episode follow-through

`the-last-approval` adds a 32.4-second, two-device story across iMessage, Teams, and Snapchat, authored entirely through the canonical API. It uses parallel conversations, images, quoted replies, tapbacks, exact message framing, a notification deep link, an answered native call, and app switching. Durations and action references replace absolute timestamp arithmetic.

Building and rendering it exposed concrete integration faults: Snapchat lacked bootstrap schemas; Teams did not synchronize the renderer conversation ID; iMessage's latest-message alias duplicated entity projections; Teams/Snapchat registered missing sounds; Teams' camera geometry differed from its rendered messages. These are fixed at their owning package boundaries. Teams now shares text geometry and scrolling between headless layout and rendering. Video media uses declared duration as its default hold, with an explicit override.

Snapchat's unopened media surfaced another missing convenience: `chat.viewMedia(handle)` now opens a saved snap, reserves viewing time, and returns to chat. The viewer uses the shared public-asset resolver for images and frame-relative playback for videos. Its header respects system insets and status-bar contrast. The story deliberately shows the placeholder draft before the approved launch board.

Verification for this increment: 852 tests across 27 packages pass; all 71 registered episodes validate; the video build, solution typecheck, root lint, render-determinism policy, and updated docs build pass. The final story exported 972 frames at 30 fps and was visually reviewed. Independent browser renders match at frames 135, 315, 450, 555, 720, and 915, with no media-loading errors. The earlier OS-surface raster differences still block the full release gate; no tolerances or goldens were changed for this increment.

## Conversation setup, capability types, and render feedback

Ordinary conversations now use `phone.app(name).chat({ with, as, id?, title?, open? })`. Seven app-owned recipes create participants, account state, conversation records, and initial views while preserving seeded history. The demanding story and first-episode example use these declarations. Teams now carries its actual current account through runtime state, outgoing-message detection, thread UI, and notification replies instead of assuming `u_me`.

Conversation and social callbacks expose each app's supported operations in TypeScript, including fluent chains. Compile-time regression examples reject unsupported attachments, typing, quoted replies, media viewers, reaction kinds, missing social accounts, and Instagram posts without images. Runtime guards remain for JavaScript input.

`scene.frame(phone, { duration })`, phone arrays, and `context` reuse semantic subjects and existing framing guards. A phone group requires an explicit duration; action handles retain their phase timing. Direction reserves the interval without advancing the dialogue cursor. Ownership, empty/duplicate phone groups, and overlapping camera intent are checked.

Preview exports, production renders, composition selection, and pixel probes share browser/media diagnostics. Browser errors and media-loading/playback failures reject the operation even if Remotion returns a file. A real browser check with an intentionally missing image confirmed that an otherwise successful black-frame render is rejected.

Visual review caught a conflict between the action mount and a wider context guard. Context shots now mount the whole declared group, so stabilization cannot pull another phone out of frame. A regression assertion covers that mount, and the notification scene was rendered again to verify both phones remain visible. Detailed Teams tracks also inherit the seeded account, with a regression check for a non-default identity.

The earlier OS pixel failures were localized to the status-bar signal icon. Equivalent SVG paths replace rounded rectangles; four repeated OS probes and the full 53-probe independent-render suite passed. The icon change intentionally updates 49 reference images. Comparison against a backup of the existing working-tree references found 90 small changed regions, all visually reviewed as signal-icon edges; pixel tolerances were not changed.

Final verification: `mise exec -- pnpm verify:release` passed, including 863 tests across 27 packages, 71 episode validations, all 53 independent/golden pixel probes, production render-service smoke, package/root lint, solution types, builds, and docs verification. The demanding story also passed independent browser checks at frames 45, 135, 315, 450, 555, 720, and 915; its corrected context shot was checked again after the mount fix. The earlier OS raster blocker is resolved by the icon change and reviewed references.

## Capability, series, and timing checkpoint

- iMessage now shares the structured text-input contract and deterministic input scheduler with WhatsApp/X: automatic cadence, explicit durations, correction scripts, Unicode graphemes, and exact submission references.
- Instagram, LinkedIn, and Snapchat project individual message entities from app-owned geometry also used by their views. Text wrapping, message positions, and scrolling no longer depend on browser effects or placeholder rectangles.
- `after-hours-1`, `after-hours-2`, and `after-hours-3` are registered stories sharing cast, two phones, and seeded history through ordinary typed functions. Regression checks prove dialogue edits move later scenes automatically.
- Schedule inspection reports typing/waiting/settling/reading budgets and their reasons, plus camera, caption, voice, and authored audio intervals. Detailed track events reserve their full duration; camera conflicts identify both shots and an available boundary.
- Browser review exposed and fixed reversed Instagram/LinkedIn status-bar themes and LinkedIn's mixed timestamp units. Relative LinkedIn labels now respect FPS.
- The release gate passed, including validation of 74 registered definitions, all 53 existing pixel/golden probes, render-service smoke, and docs verification. Follow-up visual corrections passed solution types, focused zero-warning production lint, and affected suites (81 episode tests, including 11 new capability/series/timing checks; three additional LinkedIn FPS cases).
- Nine unique new independent-browser frame probes cover input, retained message focus, and final decisions across all three series parts. LinkedIn's three frames were repeated after the timestamp correction; all passed. No golden references or raster tolerances were changed in this increment.
