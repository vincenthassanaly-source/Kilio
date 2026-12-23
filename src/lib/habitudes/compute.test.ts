import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { shiftDate } from "@/lib/date/iso";
import { appliquerValeurDuJour, calculerStreak, formaterValeur, iconeValide } from "./compute";

// Régression : l'ancien code construisait `new Date(`${date}T00:00:00`)`
// (sans `Z`), interprété en heure locale du process. Avec TZ=Europe/Paris
// (UTC+2 en septembre), minuit local converti en UTC retombait sur la
// veille, donc même le jour demandé n'était plus trouvé dans la Map —
// streak cassé dès le premier jour. On force ce fuseau ici pour vérifier
// que le calcul reste correct indépendamment du fuseau du serveur.
describe("calculerStreak (fuseau horaire)", () => {
  const TZ_ORIGINAL = process.env.TZ;

  beforeEach(() => {
    process.env.TZ = "Europe/Paris";
  });

  afterEach(() => {
    process.env.TZ = TZ_ORIGINAL;
  });

  it("compte le jour demandé même quand le serveur tourne en heure de Paris", () => {
    const entries = new Map([
      ["2026-09-24", 1],
      ["2026-09-25", 1],
      ["2026-09-26", 1],
    ]);

    expect(calculerStreak(entries, "2026-09-26")).toBe(3);
  });

  it("s'arrête au premier jour manquant", () => {
    const entries = new Map([
      ["2026-09-25", 1],
      ["2026-09-26", 1],
    ]);

    expect(calculerStreak(entries, "2026-09-26")).toBe(2);
  });

  it("part de la veille quand le jour demandé n'a pas encore d'entrée", () => {
    const entries = new Map([
      ["2026-09-24", 1],
      ["2026-09-25", 1],
    ]);

    expect(calculerStreak(entries, "2026-09-26")).toBe(2);
  });

  it("part de la veille quand le jour demandé a été décoché (valeur 0)", () => {
    const entries = new Map([
      ["2026-09-25", 1],
      ["2026-09-26", 0],
    ]);

    expect(calculerStreak(entries, "2026-09-26")).toBe(1);
  });

  it("renvoie 0 quand ni le jour demandé ni la veille n'ont d'entrée", () => {
    const entries = new Map([["2026-09-24", 1]]);

    expect(calculerStreak(entries, "2026-09-26")).toBe(0);
  });

  it("shiftDate(-1) reste correct autour d'un changement de mois", () => {
    expect(shiftDate("2026-10-01", -1)).toBe("2026-09-30");
  });
});

import {
  calculerStreakHebdo,
  calculerTauxReussite,
  lundiDe,
} from "./compute";

const hebdo3 = { type: "boolean" as const, valeur_cible: null, frequence_hebdo: 3 };
const quotidienne = { type: "boolean" as const, valeur_cible: null, frequence_hebdo: null };

describe("lundiDe", () => {
  it("renvoie le lundi de la semaine (dimanche inclus)", () => {
    expect(lundiDe("2026-09-30")).toBe("2026-09-28"); // mercredi
    expect(lundiDe("2026-09-28")).toBe("2026-09-28");
    expect(lundiDe("2026-10-04")).toBe("2026-09-28"); // dimanche
  });
});

describe("calculerStreakHebdo", () => {
  const jours = (...d: string[]) => new Map(d.map((j) => [j, 1]));

  it("compte les semaines consécutives où la fréquence est atteinte", () => {
    const entries = jours(
      "2026-09-14", "2026-09-16", "2026-09-18", // sem. du 14
      "2026-09-21", "2026-09-22", "2026-09-25", // sem. du 21
      "2026-09-28", "2026-09-29", "2026-09-30" // sem. du 28 (en cours, atteinte)
    );
    expect(calculerStreakHebdo(hebdo3, entries, "2026-09-30")).toBe(3);
  });

  it("ne casse pas la série tant que la semaine en cours n'est pas atteinte", () => {
    const entries = jours("2026-09-21", "2026-09-22", "2026-09-25", "2026-09-28");
    expect(calculerStreakHebdo(hebdo3, entries, "2026-09-30")).toBe(1);
  });

  it("s'arrête à la première semaine manquée", () => {
    const entries = jours("2026-09-14", "2026-09-16", "2026-09-18", "2026-09-28", "2026-09-29", "2026-09-30");
    expect(calculerStreakHebdo(hebdo3, entries, "2026-09-30")).toBe(1);
  });

  it("renvoie 0 pour une habitude quotidienne", () => {
    expect(calculerStreakHebdo(quotidienne, jours("2026-09-30"), "2026-09-30")).toBe(0);
  });
});

describe("calculerTauxReussite", () => {
  it("quotidienne : jours faits / jours de la période", () => {
    const entries = new Map([["2026-09-01", 1], ["2026-09-02", 1], ["2026-09-04", 0]]);
    expect(calculerTauxReussite(quotidienne, entries, "2026-09-01", "2026-09-04")).toEqual({
      faits: 2,
      attendus: 4,
    });
  });

  it("hebdo : plafonne les jours faits à la fréquence par semaine", () => {
    const entries = new Map(
      ["2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18"].map((j) => [j, 1] as [string, number])
    );
    const r = calculerTauxReussite(hebdo3, entries, "2026-09-14", "2026-09-20");
    expect(r.faits).toBe(3);
    expect(r.attendus).toBe(3);
  });

  it("quantifiée avec cible : ne compte que si la cible est atteinte", () => {
    const eau = { type: "quantifiee" as const, valeur_cible: 8, frequence_hebdo: null };
    const entries = new Map([["2026-09-01", 8], ["2026-09-02", 5]]);
    expect(calculerTauxReussite(eau, entries, "2026-09-01", "2026-09-02").faits).toBe(1);
  });
});

import { erreurValeurEntree, VALEUR_MAX_ENTREE_HABITUDE } from "./compute";

describe("erreurValeurEntree", () => {
  it("accepte 0 et les valeurs positives jusqu'à la borne", () => {
    expect(erreurValeurEntree(0)).toBeNull();
    expect(erreurValeurEntree(2.5)).toBeNull();
    expect(erreurValeurEntree(VALEUR_MAX_ENTREE_HABITUDE)).toBeNull();
  });

  it("rejette une valeur négative avec un message clair", () => {
    expect(erreurValeurEntree(-1)).toBe("La valeur ne peut pas être négative.");
  });

  it("rejette une valeur au-delà de la borne haute ou non finie", () => {
    expect(erreurValeurEntree(VALEUR_MAX_ENTREE_HABITUDE + 1)).toMatch(/dépasser/);
    expect(erreurValeurEntree(Number.NaN)).toBe("La valeur doit être un nombre.");
  });
});

describe("iconeValide", () => {
  it("accepte rien ou un seul emoji, même composé", () => {
    for (const icone of ["", "🏃", "👨‍👩‍👧‍👦", "🇫🇷", "✍🏽"]) expect(iconeValide(icone)).toBe(true);
  });
  it("refuse un texte ou plusieurs emojis, qui débordent de l'anneau", () => {
    for (const icone of ["sport", "🏃🏃"]) expect(iconeValide(icone)).toBe(false);
  });
});

describe("formaterValeur", () => {
  it("écrit les décimales à la française", () => {
    expect(formaterValeur(2.5)).toBe("2,5");
    expect(formaterValeur(8)).toBe("8");
  });
});

describe("appliquerValeurDuJour", () => {
  const hebdo = { type: "boolean" as const, valeur_cible: null, frequence_hebdo: 3, faitsCetteSemaine: 1, entreeDuJour: null };

  it("ajoute puis retire le jour du compteur de la semaine", () => {
    const cochee = { ...appliquerValeurDuJour(hebdo, 1), entreeDuJour: { valeur: 1 } };
    expect(cochee.faitsCetteSemaine).toBe(2);
    expect(appliquerValeurDuJour(cochee, 1).faitsCetteSemaine).toBe(2);
    expect(appliquerValeurDuJour(cochee, 0).faitsCetteSemaine).toBe(1);
  });

  it("une quantité ne compte qu'une fois l'objectif atteint", () => {
    const eau = { ...hebdo, type: "quantifiee" as const, valeur_cible: 8 };
    expect(appliquerValeurDuJour(eau, 5).faitsCetteSemaine).toBe(1);
    expect(appliquerValeurDuJour(eau, 8).faitsCetteSemaine).toBe(2);
  });

  it("ne touche pas une habitude quotidienne", () => {
    const quotidienne = { ...hebdo, frequence_hebdo: null, faitsCetteSemaine: 0 };
    expect(appliquerValeurDuJour(quotidienne, 1)).toBe(quotidienne);
  });
});
