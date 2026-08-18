import { describe, expect, it } from "vitest";
import { assertPlanArchivable } from "./db";

describe("hybrid plan catalog archive policy", () => {
  it("allows an unused non-default plan to be retired", () => {
    expect(() => assertPlanArchivable("growth", 0)).not.toThrow();
  });

  it("protects the default starter plan from retirement", () => {
    expect(() => assertPlanArchivable("starter", 0)).toThrow("default starter plan cannot be archived");
  });

  it("blocks archival while subscribers still retain the plan mapping", () => {
    expect(() => assertPlanArchivable("growth", 1)).toThrow("Move active subscribers");
  });
});
