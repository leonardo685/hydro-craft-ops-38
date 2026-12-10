import { describe, expect, it } from "vitest";
import { isStaleQuoteSave, wouldZeroExistingPrice } from "./quote-save-guard";

describe("quote save guards", () => {
  it("blocks saving when the database quote was updated after the form loaded", () => {
    expect(
      isStaleQuoteSave("2026-12-08T21:46:53.691Z", "2026-12-08T21:50:01.803Z"),
    ).toBe(true);
    expect(
      isStaleQuoteSave("2026-12-08T21:50:01.803Z", "2026-12-08T21:50:01.803Z"),
    ).toBe(false);
    expect(isStaleQuoteSave(null, "2026-12-08T21:50:01.803Z")).toBe(false);
  });

  it("flags an edit that would overwrite a positive saved price with zero", () => {
    expect(wouldZeroExistingPrice(10976, 0)).toBe(true);
    expect(wouldZeroExistingPrice("10976", "")).toBe(true);
    expect(wouldZeroExistingPrice(0, 0)).toBe(false);
    expect(wouldZeroExistingPrice(10976, 9500)).toBe(false);
  });
});