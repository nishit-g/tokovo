import type {
  InputCadenceIR,
  InputDirectionIR,
  InputKeyboardIR,
  InputSourceIR,
} from "./v2/index.js";

export interface StructuredTextInputOptions {
  /** Exact authored typing window. Omit to use deterministic natural cadence. */
  duration?: string | number;
  style?: InputCadenceIR["style"];
  id?: string;
  locale?: string;
  direction?: InputDirectionIR;
  source?: InputSourceIR;
  seed?: string | number;
  cadence?: InputCadenceIR;
  keyboard?: InputKeyboardIR;
  correction?: {
    typed: string;
    replace: string;
    with: string;
    pauseFrames?: number;
  };
}
