import { describe, expect, it } from "vitest";
import { EngineConfig } from "../engine/config.js";
import {
  getLogger,
  LogCollector,
  logAudioCrossfade,
  logAudioDucking,
  logAudioPlay,
  logAudioPolicyDrop,
  logAudioStop,
  logEngineError,
  logEngineEvent,
  logEnginePerf,
  logEngineWarn,
} from "../logger/index.js";

describe("engine runtime utilities", () => {
  it("reads engine config from globals", () => {
    (globalThis as any).__TOKOVO_LOG_EVENTS = true;
    (globalThis as any).__TOKOVO_LOG_PERF = true;
    (globalThis as any).__TOKOVO_LOG_AUDIO = true;

    expect(EngineConfig.logEvents).toBe(true);
    expect(EngineConfig.logPerformance).toBe(true);
    expect(EngineConfig.logAudio).toBe(true);

    delete (globalThis as any).__TOKOVO_LOG_EVENTS;
    delete (globalThis as any).__TOKOVO_LOG_PERF;
    delete (globalThis as any).__TOKOVO_LOG_AUDIO;
  });

  it("logs via the core runtime logger helpers without throwing", () => {
    const collector = new LogCollector();
    const logger = getLogger();
    logger.configure({
      consoleOutput: false,
      minLevel: "debug",
      components: [],
    });
    logger.clearSinks();
    logger.addSink(collector);

    logEngineEvent("APP", "TEST", 1);
    logEnginePerf("step", 2);
    logEngineWarn("warn");
    logEngineError("error");
    logEngineError("error", undefined, { at: 1, kind: "APP", type: "TEST" });

    logAudioPolicyDrop({
      soundId: "a",
      bus: "sfx",
      frame: 0,
      reason: "spam_gate",
      alternateSound: "a_soft",
      replacedBy: "b",
    });
    logAudioPlay("sound", "sfx", 1);
    logAudioStop("sound", 2);
    logAudioCrossfade("a", "b", 10, 1);
    logAudioDucking("music", 0.5, "ui", 1);

    expect(collector.peek().length).toBeGreaterThan(0);
  });
});
