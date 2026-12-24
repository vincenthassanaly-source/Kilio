// @vitest-environment node
import { expect, it } from "vitest";
import nextConfig from "../../next.config";

it("pose les en-têtes de sécurité sur toutes les pages", async () => {
  const regles = await nextConfig.headers!();
  const entetes = Object.fromEntries(regles.find((r) => r.source === "/(.*)")!.headers.map((h) => [h.key, h.value]));
  expect(entetes).toMatchObject({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  });
  for (const directive of ["base-uri 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'self'"]) {
    expect(entetes["Content-Security-Policy"]).toContain(directive);
  }
  expect(entetes["Permissions-Policy"]).toContain("microphone=()");
});
