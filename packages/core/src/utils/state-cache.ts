import type { WorldState, TimelineEvent } from "../types.js";

export interface StateCache {
  keyframeStates: Map<number, WorldState>;
  sortedFrames: number[];
  keyframeInterval: number;
  lastComputedFrame: number;
  lastState: WorldState | null;
  episodeId?: string;
  eventSignature?: string;
}

export interface StateCacheIdentity {
  episodeId?: string;
  eventSignature?: string;
}

export function createStateCache(
  keyframeInterval = 300,
  identity: StateCacheIdentity = {},
): StateCache {
  return {
    keyframeStates: new Map(),
    sortedFrames: [],
    keyframeInterval,
    lastComputedFrame: -1,
    lastState: null,
    episodeId: identity.episodeId,
    eventSignature: identity.eventSignature,
  };
}

export function computeEventSignature(events: TimelineEvent[]): string {
  return `${events.length}:${computeContentSignature(events)}`;
}

/** Stable, browser-safe identity for JSON data; not a cryptographic digest. */
export function computeContentSignature(value: unknown): string {
  const serialized = JSON.stringify(value, (_key, entry) =>
    entry !== null && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
      : entry,
  );
  if (serialized === undefined) throw new Error("SIGNATURE_JSON_REQUIRED");
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < serialized.length; index++) {
    const code = serialized.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return [first, second].map((hash) => (hash >>> 0).toString(16).padStart(8, "0")).join("");
}

export function setStateCacheIdentity(
  cache: StateCache,
  identity: StateCacheIdentity,
): void {
  cache.episodeId = identity.episodeId;
  cache.eventSignature = identity.eventSignature;
}

export function ensureStateCacheIdentity(
  cache: StateCache,
  identity: StateCacheIdentity,
): void {
  if (
    cache.episodeId !== identity.episodeId ||
    cache.eventSignature !== identity.eventSignature
  ) {
    clearStateCache(cache);
    setStateCacheIdentity(cache, identity);
  }
}

export function getCachedStateForFrame(
  cache: StateCache,
  t: number,
): { state: WorldState; fromFrame: number } | null {
  if (cache.lastComputedFrame === t && cache.lastState) {
    return { state: cache.lastState, fromFrame: t };
  }

  if (
    cache.lastState &&
    cache.lastComputedFrame >= 0 &&
    cache.lastComputedFrame < t
  ) {
    return {
      state: cache.lastState,
      fromFrame: cache.lastComputedFrame,
    };
  }

  const nearestKeyframe =
    Math.floor(t / cache.keyframeInterval) * cache.keyframeInterval;
  const cached = cache.keyframeStates.get(nearestKeyframe);

  if (cached) {
    return { state: cached, fromFrame: nearestKeyframe };
  }

  let low = 0;
  let high = cache.sortedFrames.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (cache.sortedFrames[mid] < t) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  for (let i = low - 1; i >= 0; i--) {
    const frame = cache.sortedFrames[i];
    const state = cache.keyframeStates.get(frame);
    if (state) {
      return { state, fromFrame: frame };
    }
  }

  return null;
}

function insertSorted(arr: number[], value: number): void {
  let low = 0;
  let high = arr.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (arr[mid] < value) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  if (arr[low] !== value) {
    arr.splice(low, 0, value);
  }
}

export function cacheStateAtKeyframe(
  cache: StateCache,
  frame: number,
  state: WorldState,
): void {
  if (frame % cache.keyframeInterval === 0) {
    if (!cache.keyframeStates.has(frame)) {
      insertSorted(cache.sortedFrames, frame);
    }
    cache.keyframeStates.set(frame, state);
  }
  cache.lastComputedFrame = frame;
  cache.lastState = state;
}

export function invalidateCacheAfter(cache: StateCache, frame: number): void {
  for (const cachedFrame of cache.keyframeStates.keys()) {
    if (cachedFrame > frame) {
      cache.keyframeStates.delete(cachedFrame);
    }
  }
  cache.sortedFrames = cache.sortedFrames.filter((f) => f <= frame);
  if (cache.lastComputedFrame > frame) {
    cache.lastComputedFrame = -1;
    cache.lastState = null;
  }
}

export function clearStateCache(cache: StateCache): void {
  cache.keyframeStates.clear();
  cache.sortedFrames = [];
  cache.lastComputedFrame = -1;
  cache.lastState = null;
}
