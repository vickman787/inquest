import { describe, expect, it } from "vitest";
import {
  PHASE_ORDER,
  assertForwardOnly,
  canAdvance,
  phaseIndex,
} from "../src/phases.ts";

describe("phase machine", () => {
  it("uses the five brief phases in order", () => {
    expect(PHASE_ORDER).toEqual([
      "opening",
      "evidence",
      "examination",
      "deliberation",
      "verdict",
    ]);
  });

  it("allows only forward moves", () => {
    expect(canAdvance("opening", "evidence")).toBe(true);
    expect(canAdvance("opening", "verdict")).toBe(true);
    expect(canAdvance("evidence", "opening")).toBe(false);
    expect(canAdvance("deliberation", "deliberation")).toBe(false);
    expect(phaseIndex("verdict")).toBe(4);
  });

  it("throws on backward or repeated transitions", () => {
    expect(() => assertForwardOnly("evidence", "opening")).toThrow();
    expect(() => assertForwardOnly("deliberation", "deliberation")).toThrow();
    expect(() =>
      assertForwardOnly("verdict", "examination"),
    ).toThrow();
    expect(() => assertForwardOnly("opening", "verdict")).not.toThrow();
  });
});
