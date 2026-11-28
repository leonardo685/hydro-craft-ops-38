import { describe, expect, it } from "vitest";
import { canRetryNotification, notificationState } from "./follow-up";
import { supportsFollowUp } from "./company-features";

describe("follow up", () => {
  it("is available only for the US company", () => {
    expect(supportsFollowUp("Mec Hydro Hydraulics")).toBe(true);
    expect(supportsFollowUp("MEC HIDRO")).toBe(false);
  });
  it("allows retrying failed notifications", () => {
    expect(canRetryNotification({ status: "failed" })).toBe(true);
  });
  it("never retries sent notifications", () => {
    expect(canRetryNotification({ status: "sent" })).toBe(false);
  });
  it("treats a send stuck for over 10 minutes as uncertain", () => {
    const now = Date.parse("2026-11-28T12:11:00Z");
    expect(notificationState({ status: "sending", sending_started_at: "2026-11-28T12:00:00Z" }, now)).toBe("uncertain");
    expect(canRetryNotification({ status: "sending", sending_started_at: "2026-11-28T12:05:00Z" }, now)).toBe(false);
  });
});
