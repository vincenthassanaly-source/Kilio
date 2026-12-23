import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { champDuree, parseTacheInput, parseTagFields } from "./formulaire";

const LISTE = "33333333-3333-4333-8333-333333333333";

function form(champs: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  return fd;
}

describe("parseTacheInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-09T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("refuse un titre ou une liste manquants / invalides", () => {
    expect(parseTacheInput(form({ liste_id: LISTE }))).toEqual({ ok: false, error: "Le titre est requis." });
    expect(parseTacheInput(form({ titre: "a" }))).toEqual({ ok: false, error: "La liste est requise." });
    expect(parseTacheInput(form({ titre: "a", liste_id: "x" }))).toEqual({
      ok: false,
      error: "Liste introuvable.",
    });
  });

  it("valide dates, heures, priorité et fréquence", () => {
    const base = { titre: "a", liste_id: LISTE };
    expect(parseTacheInput(form({ ...base, echeance: "9/10" }))).toMatchObject({ ok: false });
    expect(parseTacheInput(form({ ...base, heure: "25:00" }))).toMatchObject({ ok: false });
    expect(parseTacheInput(form({ ...base, heure: "10:00", heure_fin: "09:00" }))).toMatchObject({
      error: "L'heure de fin doit être après l'heure de début.",
    });
    expect(parseTacheInput(form({ ...base, priorite: "urgente" }))).toMatchObject({ error: "Priorité invalide." });
    expect(parseTacheInput(form({ ...base, recurrence_frequence: "jamais" }))).toMatchObject({
      error: "Fréquence de récurrence invalide.",
    });
  });

  it("force l'échéance à aujourd'hui pour une tâche du jour sans date", () => {
    const r = parseTacheInput(form({ titre: "a", liste_id: LISTE, programme_jour: "on" }));
    expect(r).toMatchObject({ ok: true, value: { echeance: "2026-10-09", programme_jour: true } });
  });

  it("une heure sans date vaut pour aujourd'hui (sinon ni heure affichée, ni rappel)", () => {
    const base = { titre: "a", liste_id: LISTE, heure: "10:00" };
    expect(parseTacheInput(form(base))).toMatchObject({ value: { echeance: "2026-10-09" } });
    expect(parseTacheInput(form({ ...base, echeance: "2026-10-12" }))).toMatchObject({ value: { echeance: "2026-10-12" } });
    expect(parseTacheInput(form({ ...base, toute_la_journee: "on" }))).toMatchObject({ value: { echeance: null } });
  });

  it("refuse une fin de récurrence avant l'échéance", () => {
    const base = { titre: "a", liste_id: LISTE, echeance: "2026-10-12", recurrence_frequence: "mensuel" };
    expect(parseTacheInput(form({ ...base, recurrence_fin: "2026-10-01" }))).toEqual({
      ok: false,
      error: "La fin de la récurrence doit être après l'échéance.",
    });
    expect(parseTacheInput(form({ ...base, recurrence_fin: "2026-10-12" }))).toMatchObject({ ok: true });
  });

  it("toute la journée efface heures et ne garde que le rappel 1440", () => {
    const r = parseTacheInput(
      form({ titre: "a", liste_id: LISTE, toute_la_journee: "on", heure: "10:00", rappel_minutes: "1440" })
    );
    expect(r).toMatchObject({ ok: true, value: { heure: null, heure_fin: null, rappel_minutes: 1440 } });
    const autre = parseTacheInput(
      form({ titre: "a", liste_id: LISTE, toute_la_journee: "on", rappel_minutes: "10" })
    );
    expect(autre).toMatchObject({ ok: true, value: { rappel_minutes: null } });
  });

  it("ignore le rappel sans heure et la fin de récurrence sans fréquence", () => {
    const r = parseTacheInput(
      form({ titre: "a", liste_id: LISTE, rappel_minutes: "10", recurrence_fin: "2027-01-01" })
    );
    expect(r).toMatchObject({ ok: true, value: { rappel_minutes: null, recurrence_fin: null } });
  });

  it("transmet la durée saisie et son état initial", () => {
    const r = parseTacheInput(form({ titre: "a", liste_id: LISTE, duree_minutes: "30", duree_initiale: "15" }));
    expect(r).toMatchObject({ ok: true, duree: { valeur: 30, initiale: true } });
    expect(parseTacheInput(form({ titre: "a", liste_id: LISTE, duree_minutes: "zz" }))).toMatchObject({
      error: "Durée invalide (entre 1 minute et 24 h).",
    });
  });
});

describe("champDuree", () => {
  it("n'écrit la durée que si elle existe ou existait", () => {
    expect(champDuree({ valeur: null, initiale: false })).toEqual({});
    expect(champDuree({ valeur: null, initiale: true })).toEqual({ duree_minutes: null });
    expect(champDuree({ valeur: 20, initiale: false })).toEqual({ duree_minutes: 20 });
  });
});

describe("parseTagFields", () => {
  it("dédoublonne et nettoie les nouveaux tags", () => {
    const fd = new FormData();
    fd.append("tag_ids", "a");
    fd.append("tag_ids", "");
    fd.set("nouveaux_tags", " x, #y ,x,, #");
    expect(parseTagFields(fd)).toEqual({ tagIds: ["a"], nouveauxNoms: ["x", "y"] });
  });
});
