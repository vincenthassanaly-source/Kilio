import { describe, expect, it } from "vitest";
import { clePushValide, endpointPushValide } from "./endpoint";

describe("endpointPushValide", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QAbc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepte %s", (url) => {
    expect(endpointPushValide(url)).toBe(true);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/x",
    "https://intranet/x",
    "https://service.internal/x",
    "https://user:mdp@fcm.googleapis.com/x",
    "javascript:alert(1)",
    "pas une url",
    "",
  ])("refuse %s", (url) => {
    expect(endpointPushValide(url)).toBe(false);
  });

  it("refuse un endpoint trop long ou non textuel", () => {
    expect(endpointPushValide(`https://fcm.googleapis.com/${"a".repeat(3000)}`)).toBe(false);
    expect(endpointPushValide(null)).toBe(false);
  });
});

describe("clePushValide", () => {
  it("accepte une clé base64url et refuse le reste", () => {
    expect(clePushValide("BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ")).toBe(true);
    expect(clePushValide("a b")).toBe(false);
    expect(clePushValide("")).toBe(false);
    expect(clePushValide("a".repeat(300))).toBe(false);
    expect(clePushValide(42)).toBe(false);
  });
});
