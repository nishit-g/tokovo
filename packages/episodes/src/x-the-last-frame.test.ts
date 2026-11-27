import { XPlugin } from "@tokovo/apps-x/plugin";
import { prepareTrackEpisode } from "@tokovo/compiler";
import { describe, expect, it } from "vitest";
import xTheLastFrame from "./stories/x-the-last-frame.episode.js";

describe("The Last Frame", () => {
  it("invalidates story layers for content edits and preserves them for camera edits", () => {
    const source = xTheLastFrame.build();
    const prepare = (ir: typeof source) => prepareTrackEpisode(ir, [XPlugin], { log: false });
    const original = prepare(source);
    const edited = structuredClone(source);
    const reply = edited.events.find((event) => event.kind === "APP" && event.type === "TWEET_REPLY");
    if (!reply || reply.kind !== "APP") throw new Error("Expected reply fixture");
    reply.payload = { ...reply.payload, text: "The launch moved to tomorrow." };
    const changed = prepare(edited);
    expect(changed.eventSignature).not.toBe(original.eventSignature);
    expect(changed.cinematics?.storySignature).not.toBe(original.cinematics?.storySignature);

    const background = structuredClone(source);
    background.background = { type: "gradient", gradient: "linear-gradient(#000, #fff)", opacity: 1 };
    expect(prepare(background).cinematics?.storySignature).not.toBe(original.cinematics?.storySignature);

    const device = structuredClone(source);
    device.devices[0].os = { ...device.devices[0].os, battery: 23 };
    expect(prepare(device).cinematics?.storySignature).not.toBe(original.cinematics?.storySignature);

    const input = structuredClone(source);
    const session = input.inputSessions?.[0];
    if (!session) throw new Error("Expected input fixture");
    session.keyboard.appearance = "dark";
    expect(prepare(input).cinematics?.storySignature).not.toBe(original.cinematics?.storySignature);

    const camera = structuredClone(source);
    if (!camera.cinematics) throw new Error("Expected camera fixture");
    camera.cinematics.defaultCameraPlanId = "optical";
    camera.cinematics.cameraPlans[0].rigs[0].composer.targetFill += 0.01;
    const reframed = prepare(camera);
    expect(reframed.cinematics?.storySignature).toBe(original.cinematics?.storySignature);
    expect(reframed.cinematics?.cameraSignatures).not.toEqual(original.cinematics?.cameraSignatures);
  });

  it("ships a complete X story with a safe default cut and an optical cut", () => {
    const ir = xTheLastFrame.build();
    const prepared = prepareTrackEpisode(ir, [XPlugin], {
      log: false,
      validate: true,
    });
    const cinematics = prepared.cinematics;

    expect(xTheLastFrame.meta.id).toBe("x-the-last-frame");
    expect(ir.durationInFrames).toBe(1140);
    expect(cinematics?.storySignature).toMatch(/^[a-f0-9]{16}$/);
    expect(cinematics?.defaultCameraPlanId).toBe("directed");
    expect(
      cinematics?.cameraPrograms.map((program) => program.plan.id),
    ).toEqual(["directed", "optical"]);

    const directed = cinematics?.cameraPrograms.find(
      (program) => program.plan.id === "directed",
    );
    const optical = cinematics?.cameraPrograms.find(
      (program) => program.plan.id === "optical",
    );

    expect(directed?.projectionBackendRequirement).toBe("composited");
    expect(optical?.projectionBackendRequirement).toBe("texture");
    expect(optical?.coverageByOutput["portrait-main"]?.gaps).toEqual([]);
    expect(optical?.plan.lenses.map((lens) => lens.modelId)).toEqual(
      expect.arrayContaining([
        "wide-angle-barrel",
        "fisheye",
        "anamorphic-edge-stretch",
      ]),
    );

    const xEvents = ir.events.filter(
      (event) => event.kind === "APP" && event.appId === "app_x",
    );
    expect(xEvents.some((event) => event.type === "TWEET_REPLY")).toBe(true);
    expect(xEvents.filter((event) => event.type === "DM_SEND")).toHaveLength(2);
    expect(xEvents.filter((event) => event.type === "DM_RECEIVE")).toHaveLength(
      3,
    );
    expect(xEvents.some((event) => event.type === "DM_REACT")).toBe(true);
    expect(xEvents.some((event) => event.type === "SET_SCROLL")).toBe(true);
    expect(xEvents.some((event) => event.type === "TWEET_CREATE")).toBe(true);
    expect(ir.notificationIntents).toHaveLength(1);
    expect(ir.inputSessions?.map((session) => session.fieldId)).toEqual([
      "thread:x_launch_ops:composer",
      "thread:x_launch_ops:composer",
      "post",
    ]);
  });
});
