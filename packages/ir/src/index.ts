/**
 * @tokovo/ir
 *
 * Intermediate Representations for Tokovo DSL.
 *
 * V2 Track-based IR:
 * - TrackEvent: Typed track event union
 * - TrackEpisodeIR: Episode intermediate representation
 * - Payloads: Strongly-typed payload maps
 */

export * from "./trace.js";
export * from "./v2/index.js";

export type { StructuredTextInputOptions } from "./structured-text-input.js";
