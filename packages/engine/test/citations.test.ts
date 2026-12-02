import { describe, expect, it } from "vitest";
import {
  filterCitations,
  hasCitation,
  exhibitIndex,
} from "../src/citations.ts";
import { makeExhibits } from "./fixtures.ts";

const exhibits = makeExhibits();

describe("citations", () => {
  it("keeps known exhibit ids and drops unknown ones", () => {
    expect(
      filterCitations(["E1", "E99", "E3", "bogus"], exhibits),
    ).toEqual(["E1", "E3"]);
  });

  it("detects an empty citation set", () => {
    expect(hasCitation(filterCitations(["E99"], exhibits))).toBe(false);
    expect(hasCitation(filterCitations(["E1"], exhibits))).toBe(true);
  });

  it("indexes every exhibit id", () => {
    expect(exhibitIndex(exhibits)).toEqual(new Set(["E1", "E3", "E7"]));
  });
});
