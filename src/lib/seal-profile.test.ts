import { describe, expect, it } from "vitest";
import { getSealProfileImage } from "./seal-profile";

describe("catalog Profile-column drawings", () => {
  it("uses the RTUB cross-section from index page 8 for its continuation pages", () => {
    const image = getSealProfileImage("RTUB SUPER-DUTY ROD U-SEALS", 60);
    expect(image).toContain("profile-index-8-117.png");
    expect(getSealProfileImage("RTUB SUPER-DUTY ROD U-SEALS", 62)).toBe(image);
  });

  it("distinguishes RTUL and RTUSL profiles sharing catalog page 64", () => {
    expect(getSealProfileImage("RTUL LOADED ROD U-SEAL", 64)).toContain("profile-index-8-180.png");
    expect(getSealProfileImage("RTUSL LOADED ROD U-SEAL", 64)).toContain("profile-index-8-243.png");
  });

  it("does not substitute a product photo when a Profile drawing is unavailable", () => {
    expect(getSealProfileImage("MCPL COUPLINGS", 838)).toBeNull();
    expect(getSealProfileImage("UNKNOWN", 60)).toBeNull();
  });
});