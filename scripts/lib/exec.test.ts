import { describe, expect, it } from "vitest";
import { toolExists } from "./exec";

describe("toolExists", () => {
  it("finds a binary that is definitely on PATH", () => {
    expect(toolExists("node")).toBe(true);
  });

  it("returns false for a binary that cannot exist", () => {
    expect(toolExists("definitely-not-a-real-binary-xyz")).toBe(false);
  });
});
