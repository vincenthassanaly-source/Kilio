import { describe, expect, it } from "vitest";
import { contient, extraitAutour, motifSansAccents } from "./texte";
import { sousTitreEvenement } from "./evenement";

describe("texte de recherche", () => {
  it.each([
    ["Crème fraîche", "creme"],
    ["Creme", "crème"],
    ["Œufs", "oeufs"],
    ["OEUFS bio", "œuf"],
  ])("« %s » est trouvé par « %s »", (champ, recherche) => {
    expect(contient(champ, recherche)).toBe(true);
  });

  it("motif : lettres accentuables remplacées, caractères spéciaux toujours échappés", () => {
    expect(motifSansAccents("crème")).toBe("%_r_m_%");
    expect(motifSansAccents("œufs")).toBe("%%_fs%");
    expect(motifSansAccents("50%_")).toBe("%50\\%\\_%");
  });

  it("extrait : début du texte, ou passage autour du mot trouvé plus loin", () => {
    expect(extraitAutour("lait\n pain", "pain")).toBe("lait pain");
    const long = `${"bla ".repeat(30)}rendez-vous chez le dentiste`;
    expect(extraitAutour(long, "dentiste")).toMatch(/^….*dentiste$/);
    expect(extraitAutour(null, "x")).toBe("");
  });
});

describe("sousTitreEvenement", () => {
  const base = { date: "2026-10-20", heure: "09:30:00", toute_la_journee: false, recurrence_frequence: null, recurrence_fin: null };

  it("date en français avec l'heure, ou « journée entière »", () => {
    expect(sousTitreEvenement(base, "2026-12-22").texte).toBe("mar. 20 oct. 2026 · 09:30");
    expect(sousTitreEvenement({ ...base, heure: "00:00:00", toute_la_journee: true }, "2026-12-22").texte).toBe(
      "mar. 20 oct. 2026 · journée entière"
    );
  });

  it("série : prochaine occurrence, sinon la date de départ quand elle est finie", () => {
    const annuel = { ...base, date: "2020-03-14", recurrence_frequence: "annuel" as const };
    expect(sousTitreEvenement(annuel, "2026-12-22")).toEqual({
      date: "2027-03-14",
      texte: "dim. 14 mars 2027 · 09:30 · annuel",
    });
    expect(sousTitreEvenement({ ...annuel, recurrence_fin: "2022-01-01" }, "2026-12-22").date).toBe("2020-03-14");
  });
});
