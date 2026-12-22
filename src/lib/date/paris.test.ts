import { describe, expect, it } from "vitest";
import { aujourdhuiParis, heureParis, instantParis, msAvantMinuitParis } from "./paris";

describe("fuseau de Paris", () => {
  it("renvoie le lendemain à Paris quand il est 23 h 30 UTC en hiver", () => {
    const instant = new Date("2026-01-10T23:30:00Z");
    expect(aujourdhuiParis(instant)).toBe("2026-01-11");
    expect(heureParis(instant)).toBe("00:30");
  });

  it("applique l'heure d'été (UTC+2)", () => {
    const instant = new Date("2026-07-10T22:30:00Z");
    expect(aujourdhuiParis(instant)).toBe("2026-07-11");
    expect(heureParis(instant)).toBe("00:30");
  });

  it("compte les ms restantes avant minuit, millisecondes comprises", () => {
    const instant = new Date("2026-01-10T22:59:59.500Z"); // 23:59:59.5 à Paris
    expect(msAvantMinuitParis(instant)).toBe(500);
  });

  it.each([
    ["passage à l'heure d'été, journée de 23 h", "2027-03-28T00:30:00+01:00", "2027-03-29T00:00:00+02:00"],
    ["passage à l'heure d'hiver, journée de 25 h", "2026-10-25T00:30:00+02:00", "2026-10-26T00:00:00+01:00"],
    ["après le changement, même journée", "2027-03-28T12:00:00+02:00", "2027-03-29T00:00:00+02:00"],
    ["31 décembre", "2026-12-31T23:59:00+01:00", "2027-01-01T00:00:00+01:00"],
  ])("vise le vrai minuit : %s", (_nom, maintenant, minuit) => {
    expect(msAvantMinuitParis(new Date(maintenant))).toBe(Date.parse(minuit) - Date.parse(maintenant));
  });

  it.each([
    ["2027-01-10", "09:00", "2027-01-10T08:00:00.000Z"],
    ["2027-07-10", "09:00:00", "2027-07-10T07:00:00.000Z"],
    ["2027-03-28", "01:30", "2027-03-28T00:30:00.000Z"],
    ["2027-03-28", "03:00", "2027-03-28T01:00:00.000Z"],
    ["2026-10-25", "01:30", "2026-10-24T23:30:00.000Z"],
  ])("heure murale %s %s en instant", (date, heure, attendu) => {
    expect(instantParis(date, heure).toISOString()).toBe(attendu);
  });
});
