import { expect, it } from "vitest";
import { createTeamsInitialState } from "../runtime/initial-state.js";
import { setActiveDm, setActiveThread, setChatList, syncViewMode } from "../handlers/shared.js";

it("keeps renderer conversation identity aligned for initial views and navigation", () => {
  const state = createTeamsInitialState();
  state.screen = "dm_thread";
  state.activeDmId = "initial";
  syncViewMode(state);
  expect(state.conversationId).toBe("initial");
  setActiveDm(state, "dm");
  expect(state.conversationId).toBe("dm");
  setActiveThread(state, "channel", "thread");
  expect(state.conversationId).toBe("thread");
  setChatList(state);
  expect(state.conversationId).toBeUndefined();
  expect(state.viewMode).toBe("FEED");
});
