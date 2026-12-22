import { describe, expect, it } from "vitest";
import { decalerJour, instantParis } from "../../../supabase/functions/_shared/paris";
import {
  corpsRappel,
  corpsReporte,
  estRenvoi,
  evenementALieuLe,
  momentRappel,
  occurrenceARappeler,
  rappelDu,
  type EvenementRappel,
} from "../../../supabase/functions/envoyer-rappels-taches/compose";
import { etendreOccurrences } from "@/lib/evenements/compute";

const PARIS = { instantParis, decalerJour };
const paris = (date: string, heure: string) => instantParis(date, heure);
const ANCIEN = "2026-01-01T00:00:00Z";
const MIN = 60_000;

const tache = (jour: string, heure: string | null, rappelMinutes: number) => ({
  jour,
  heure,
  touteLaJournee: heure === null,
  rappelMinutes,
});

describe("momentRappel", () => {
  it("compte les minutes avant l'heure de Paris, été comme hiver", () => {
    expect(new Date(momentRappel(tache("2026-12-22", "09:00:00", 15), PARIS)).toISOString()).toBe("2026-12-22T07:45:00.000Z");
    expect(new Date(momentRappel(tache("2026-07-22", "09:00:00", 15), PARIS)).toISOString()).toBe("2026-07-22T06:45:00.000Z");
  });

  it("« la veille » garde la même heure d'horloge au changement d'heure", () => {
    // Passage à l'heure d'été le dimanche 28 mars 2027, à l'heure d'hiver le 31 octobre 2027.
    expect(momentRappel(tache("2027-03-28", "09:00:00", 1440), PARIS)).toBe(paris("2027-03-27", "09:00:00"));
    expect(momentRappel(tache("2027-10-31", "09:00:00", 1440), PARIS)).toBe(paris("2027-10-30", "09:00:00"));
  });

  it("l'heure est juste entre 1 h et 2 h un jour de changement d'heure", () => {
    // 01:30 le 28 mars : encore l'heure d'hiver (UTC+1).
    expect(new Date(momentRappel(tache("2027-03-28", "01:30:00", 0), PARIS)).toISOString()).toBe("2027-03-28T00:30:00.000Z");
  });

  it("toute la journée : la veille à 18 h, y compris le 31 décembre", () => {
    expect(momentRappel(tache("2027-01-01", null, 1440), PARIS)).toBe(paris("2026-12-31", "18:00:00"));
  });
});

describe("rappelDu", () => {
  const moment = paris("2026-12-22", "09:00:00");

  it("part à l'heure, et encore si le cron a manqué quelques minutes", () => {
    expect(rappelDu(moment, moment - 1, ANCIEN)).toBe(false);
    expect(rappelDu(moment, moment, ANCIEN)).toBe(true);
    expect(rappelDu(moment, moment + 61_000, ANCIEN)).toBe(true);
    expect(rappelDu(moment, moment + 14 * MIN, ANCIEN)).toBe(true);
    expect(rappelDu(moment, moment + 15 * MIN, ANCIEN)).toBe(false);
  });

  it("ne part pas si l'heure était déjà passée à la dernière modification", () => {
    const modifie = new Date(moment + 5 * MIN).toISOString();
    expect(rappelDu(moment, moment + 6 * MIN, modifie)).toBe(false);
  });

  it("part si la tâche a été créée dans la minute du rappel", () => {
    expect(rappelDu(moment, moment + 40_000, new Date(moment + 30_000).toISOString())).toBe(true);
  });
});

describe("corpsRappel", () => {
  const t = tache("2026-12-22", "09:05:00", 5);
  const moment = paris("2026-12-22", "09:00:00");
  it("donne l'heure, et ne dit pas « dans 5 min » quand le rappel est en retard", () => {
    expect(corpsRappel(t, moment, moment + 10_000)).toBe("dans 5 min (09:05)");
    expect(corpsRappel(t, moment, moment + 7 * MIN)).toBe("à 09:05");
  });
  it("la veille", () => {
    expect(corpsRappel(tache("2026-12-23", "09:05:00", 1440), 0, 0)).toBe("demain à 09:05");
    expect(corpsRappel(tache("2026-12-23", null, 1440), 0, 0)).toBe("demain");
  });
});

describe("renvoi après un échec d'envoi", () => {
  it("se distingue d'un report choisi (une heure ou plus)", () => {
    expect(estRenvoi("2026-12-22T08:01:00Z", "2026-12-22T08:00:00Z")).toBe(true);
    expect(estRenvoi("2026-12-22T09:05:00Z", "2026-12-22T08:00:00Z")).toBe(false);
    expect(estRenvoi("2026-12-22T09:05:00Z", null)).toBe(false);
  });
  it("garde un texte utile", () => {
    expect(corpsReporte({ echeance: "2026-12-22", heure: "09:05:00" }, "2026-12-22", true)).toBe("à 09:05");
    expect(corpsReporte({ echeance: "2026-12-23", heure: null }, "2026-12-22", true)).toBe("demain");
    expect(corpsReporte({ echeance: "2026-12-22", heure: "09:05:00" }, "2026-12-22", false)).toBe("Rappel reporté");
  });
});

const evenement = (champs: Partial<EvenementRappel>): EvenementRappel => ({
  date: "2026-12-22",
  heure: "09:00:00",
  toute_la_journee: false,
  rappel_minutes: 0,
  rappel_occurrence_envoyee: null,
  recurrence_frequence: null,
  recurrence_fin: null,
  updated_at: ANCIEN,
  ...champs,
});

describe("occurrenceARappeler", () => {
  it("un rappel par occurrence", () => {
    const e = evenement({ recurrence_frequence: "quotidien" });
    const now = paris("2026-12-24", "09:00:00");
    expect(occurrenceARappeler(e, "2026-12-24", now, PARIS)?.jour).toBe("2026-12-24");
    expect(occurrenceARappeler({ ...e, rappel_occurrence_envoyee: "2026-12-24" }, "2026-12-24", now + MIN, PARIS)).toBeNull();
  });

  it("rattrape après minuit un rappel de la veille au soir", () => {
    const e = evenement({ date: "2026-12-31", heure: "23:58:00" });
    expect(occurrenceARappeler(e, "2027-01-01", paris("2027-01-01", "00:03:00"), PARIS)?.jour).toBe("2026-12-31");
  });

  it("la veille d'un événement mensuel du 31, calé au dernier jour du mois", () => {
    const e = evenement({ date: "2026-12-31", recurrence_frequence: "mensuel", rappel_minutes: 1440 });
    expect(occurrenceARappeler(e, "2027-02-27", paris("2027-02-27", "09:00:00"), PARIS)?.jour).toBe("2027-02-28");
  });
});

describe("evenementALieuLe", () => {
  it.each(["quotidien", "hebdomadaire", "mensuel", "annuel"] as const)("%s : mêmes jours que l'agenda", (recurrence_frequence) => {
    const e = evenement({ date: "2024-02-29", recurrence_frequence, recurrence_fin: "2027-12-31" });
    const agenda = new Set(etendreOccurrences([e as never], "2026-12-01", "2028-03-31").map((o: { date: string }) => o.date));
    for (let jour = "2026-12-01"; jour <= "2028-03-31"; jour = decalerJour(jour, 1)) {
      expect([jour, evenementALieuLe(e, jour)]).toEqual([jour, agenda.has(jour)]);
    }
  });
});
