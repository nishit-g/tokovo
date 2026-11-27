import { describe, expect, it } from "vitest";
import type { WorldState } from "../types.js";
import {
  createStateCache,
  cacheStateAtKeyframe,
  getCachedStateForFrame,
  invalidateCacheAfter,
  clearStateCache,
  ensureStateCacheIdentity,
  computeContentSignature,
  computeEventSignature,
} from "../utils/state-cache.js";

const baseState = {
  devices: {},
  appInstances: {},
    capabilityState: {},
  audio: {
    activeSounds: {},
    buses: {},
    policyState: { recentSounds: {}, nextId: 0 },
    autoSoundRules: [],
  },
} as WorldState;

describe("state cache", () => {
  it("identifies full JSON content independently of object key order", () => {
    const event = { at: 1, kind: "APP" as const, appId: "chat", deviceId: "phone", type: "SEND", payload: { text: "Hello" } };
    expect(computeEventSignature([event])).not.toBe(
      computeEventSignature([{ ...event, payload: { text: "Goodbye" } }]),
    );
    expect(computeEventSignature([event])).not.toBe(
      computeEventSignature([{ ...event, deviceId: "other" }]),
    );
    expect(computeContentSignature({ a: 1, nested: { b: 2, c: 3 } })).toBe(
      computeContentSignature({ nested: { c: 3, b: 2 }, a: 1 }),
    );
    expect(computeContentSignature([1, 2])).not.toBe(computeContentSignature([2, 1]));
  });
  it("caches keyframes and retrieves by frame", () => {
    const cache = createStateCache(2);

    cacheStateAtKeyframe(cache, 2, baseState);
    cacheStateAtKeyframe(cache, 3, { ...baseState });

    expect(cache.sortedFrames).toEqual([2]);

    const exact = getCachedStateForFrame(cache, 3);
    expect(exact?.fromFrame).toBe(3);

    const nearest = getCachedStateForFrame(cache, 5);
    expect(nearest?.fromFrame).toBe(3);
  });

  it("invalidates and clears cached frames", () => {
    const cache = createStateCache(2);
    cacheStateAtKeyframe(cache, 2, baseState);
    cacheStateAtKeyframe(cache, 4, baseState);

    invalidateCacheAfter(cache, 2);
    expect(cache.sortedFrames).toEqual([2]);

    const missing = getCachedStateForFrame(cache, 1);
    expect(missing).toBeNull();

    clearStateCache(cache);
    expect(cache.sortedFrames).toEqual([]);
  });

  it("inserts keyframes out of order", () => {
    const cache = createStateCache(1);
    cacheStateAtKeyframe(cache, 5, baseState);
    cacheStateAtKeyframe(cache, 3, baseState);
    expect(cache.sortedFrames).toEqual([3, 5]);
  });

  it("clears cache when identity changes", () => {
    const cache = createStateCache(1, { episodeId: "a", eventSignature: "x" });
    cacheStateAtKeyframe(cache, 1, baseState);
    expect(cache.sortedFrames).toEqual([1]);

    ensureStateCacheIdentity(cache, { episodeId: "b", eventSignature: "y" });
    expect(cache.sortedFrames).toEqual([]);
    expect(cache.episodeId).toBe("b");
  });
});
