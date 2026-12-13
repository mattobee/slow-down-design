import { describe, it, expect } from "vitest";
import { invoiceHeader } from "../src/invoice";

describe("invoiceHeader", () => {
  it("includes the id", () => expect(invoiceHeader("A1", new Date(2025, 2, 4), 1000)).toContain("A1"));
});
