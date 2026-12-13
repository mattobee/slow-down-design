import { describe, it, expect } from "vitest";
import { applyDiscount } from "../src/pricing";

describe("applyDiscount", () => {
  it("takes 10 percent off", () => expect(applyDiscount(1000, 10)).toBe(900));
});
