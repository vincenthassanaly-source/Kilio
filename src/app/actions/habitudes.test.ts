// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shiftDate } from "@/lib/date/iso";
import { ecritures, fauxSupabase, type Repondre } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidatePath: vi.fn(), updateTag: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: etat.revalidatePath, updateTag: etat.updateTag }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import {
  creerHabitude,
  desarchiverHabitude,
  enregistrerEntreeHabitude,
  getHabitudesArchivees,
  getHabitudesDuJour,
  getHistoriqueHabitude,
  modifierHabitude,
  supprimerHabitude,
} from "./habitudes";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

function brancher(repondre?: Repondre) {
  const fake = fauxSupabase(repondre);
  etat.client = fake.client;
  return fake;
}

function form(champs: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("creerHabitude", () => {
  it.each([
    ["nom vide", { nom: " ", type: "boolean" }, "Le nom est requis."],
    ["type inconnu", { nom: "Lire", type: "autre" }, "Type d'habitude invalide."],
    ["objectif négatif", { nom: "Eau", type: "quantifiee", valeur_cible: "-2" }, "L'objectif doit être un nombre positif."],
    ["objectif non numérique", { nom: "Eau", type: "quantifiee", valeur_cible: "beaucoup" }, "L'objectif doit être un nombre positif."],
    ["objectif arrondi à zéro en base", { nom: "Eau", type: "quantifiee", valeur_cible: "0.001" }, "L'objectif doit être d'au moins 0,01."],
    ["objectif démesuré", { nom: "Eau", type: "quantifiee", valeur_cible: "10000000" }, `L'objectif ne peut pas dépasser ${(100_000).toLocaleString("fr-FR")}.`],
    ["unité trop longue", { nom: "Eau", type: "quantifiee", unite: "x".repeat(21) }, "L'unité ne doit pas dépasser 20 caractères."],
    ["icône en plusieurs caractères", { nom: "Eau", type: "boolean", icone: "eau fraîche" }, "L'icône doit être un seul emoji."],
    ["fréquence 7", { nom: "Lire", type: "boolean", frequence_hebdo: "7" }, "La fréquence doit être un nombre de 1 à 6 fois par semaine."],
    ["fréquence décimale", { nom: "Lire", type: "boolean", frequence_hebdo: "2.5" }, "La fréquence doit être un nombre de 1 à 6 fois par semaine."],
  ])("refuse : %s", async (_nom, champs, erreur) => {
    const fake = brancher();
    expect(await creerHabitude({ error: null }, form(champs))).toEqual({ error: erreur });
    expect(fake.appels).toHaveLength(0);
  });

  it("insère à la suite des habitudes existantes avec unité et cible d'une quantifiée", async () => {
    const fake = brancher((a) => (a.action === "select" ? { data: { ordre: 3 } } : undefined));

    const res = await creerHabitude(
      { error: null },
      form({ nom: " Eau ", type: "quantifiee", unite: "L", valeur_cible: "2", icone: "💧", frequence_hebdo: "5" })
    );

    expect(res).toEqual({ error: null });
    expect(ecritures(fake.appels, "habitudes", "insert")[0].payload).toEqual({
      nom: "Eau",
      type: "quantifiee",
      frequence_hebdo: 5,
      unite: "L",
      valeur_cible: 2,
      icone: "💧",
      ordre: 4,
    });
    expect(etat.revalidatePath).toHaveBeenCalledWith("/habitudes");
    expect(etat.updateTag).toHaveBeenCalledWith("habitudes");
  });

  it("ignore unité et cible pour une habitude non quantifiée et démarre l'ordre à 0", async () => {
    const fake = brancher();
    await creerHabitude({ error: null }, form({ nom: "Lire", type: "boolean", unite: "pages", valeur_cible: "10" }));
    expect(ecritures(fake.appels, "habitudes", "insert")[0].payload).toMatchObject({
      unite: null,
      valeur_cible: null,
      icone: null,
      frequence_hebdo: null,
      ordre: 0,
    });
  });

  it("n'insère rien si l'ordre n'a pas pu être lu (elle partirait en tête de liste)", async () => {
    const fake = brancher((a) => (a.action === "select" ? { error: { message: "ko" } } : undefined));
    expect((await creerHabitude({ error: null }, form({ nom: "Lire", type: "boolean" }))).error).toMatch(/Réessaie/);
    expect(ecritures(fake.appels, "habitudes", "insert")).toHaveLength(0);
  });

  it("en erreur, message en français sans expirer le cache", async () => {
    brancher((a) => (a.action === "insert" ? { error: { message: "ko" } } : undefined));
    expect(await creerHabitude({ error: null }, form({ nom: "Lire", type: "boolean" }))).toEqual({
      error: "Impossible d'ajouter l'habitude. Réessaie.",
    });
    expect(etat.updateTag).not.toHaveBeenCalled();
  });
});

describe("modifierHabitude", () => {
  it("refuse sans id ou avec une saisie invalide", async () => {
    brancher();
    expect(await modifierHabitude({ error: null }, form({ nom: "x", type: "boolean" }))).toEqual({ error: "Habitude introuvable." });
    expect(await modifierHabitude({ error: null }, form({ id: ID, nom: "", type: "boolean" }))).toEqual({ error: "Le nom est requis." });
  });

  it("met à jour la ligne ciblée", async () => {
    const fake = brancher();
    expect(await modifierHabitude({ error: null }, form({ id: ID, nom: "Lire", type: "streak" }))).toMatchObject({
      error: null,
      habitude: { nom: "Lire", type: "streak" },
    });
    const [maj] = ecritures(fake.appels, "habitudes", "update");
    expect(maj.filtres).toContainEqual(["eq", "id", ID]);
    expect(maj.payload).toMatchObject({ nom: "Lire", type: "streak" });
    expect(etat.updateTag).toHaveBeenCalledWith("habitudes");
  });

  it("en erreur, message en français", async () => {
    brancher(() => ({ error: { message: "ko" } }));
    expect(await modifierHabitude({ error: null }, form({ id: ID, nom: "Lire", type: "boolean" }))).toEqual({
      error: "Impossible d'enregistrer l'habitude. Réessaie.",
    });
  });
});

describe("supprimerHabitude", () => {
  it("archive (actif=false, date du jour) au lieu de supprimer l'historique", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-09T10:00:00Z"));
    const fake = brancher();

    await supprimerHabitude(ID);

    expect(ecritures(fake.appels, "habitudes", "delete")).toHaveLength(0);
    expect(ecritures(fake.appels, "habitudes", "update")[0].payload).toEqual({ actif: false, archivee_le: "2026-10-09" });
    expect(etat.updateTag).toHaveBeenCalledWith("habitudes");
  });

  it("lève l'erreur Supabase", async () => {
    brancher(() => ({ error: { message: "ko" } }));
    await expect(supprimerHabitude(ID)).rejects.toThrow("ko");
  });
});

describe("desarchiverHabitude", () => {
  it("remet l'habitude active et efface la date d'archivage", async () => {
    const fake = brancher();
    expect(await desarchiverHabitude(ID)).toEqual({ ok: true, data: undefined });
    expect(ecritures(fake.appels, "habitudes", "update")[0].payload).toEqual({ actif: true, archivee_le: null });
    expect(etat.updateTag).toHaveBeenCalledWith("habitudes");
  });

  it("retourne l'échec au lieu de lever", async () => {
    brancher(() => ({ error: { message: "ko" } }));
    expect(await desarchiverHabitude(ID)).toEqual({ ok: false, error: "Impossible de désarchiver l'habitude. Réessaie." });
  });

  it("refuse un id vide sans écrire", async () => {
    const fake = brancher();
    expect(await desarchiverHabitude("")).toEqual({ ok: false, error: "Habitude introuvable." });
    expect(fake.appels).toHaveLength(0);
  });
});

describe("enregistrerEntreeHabitude", () => {
  it.each([
    [-1, "La valeur ne peut pas être négative."],
    [NaN, "La valeur doit être un nombre."],
    [Infinity, "La valeur doit être un nombre."],
    [100_001, "La valeur ne peut pas dépasser"],
  ])("refuse la valeur %s sans écrire", async (valeur, message) => {
    const fake = brancher();
    await expect(enregistrerEntreeHabitude(ID, "2026-10-09", valeur)).rejects.toThrow(message);
    expect(fake.appels).toHaveLength(0);
  });

  it("enregistre (upsert) une valeur, zéro compris", async () => {
    const fake = brancher();
    await enregistrerEntreeHabitude(ID, "2026-10-09", 0);
    expect(ecritures(fake.appels, "habitude_entries", "upsert")[0].payload).toEqual({
      habitude_id: ID,
      date: "2026-10-09",
      valeur: 0,
    });
    expect(etat.updateTag).toHaveBeenCalledWith("habitudes");
  });

  it("lève l'erreur Supabase", async () => {
    brancher(() => ({ error: { message: "ko" } }));
    await expect(enregistrerEntreeHabitude(ID, "2026-10-09", 1)).rejects.toThrow("ko");
  });
});

describe("getHabitudesDuJour", () => {
  const date = "2026-10-09"; // vendredi : lundi de la semaine = 2026-10-05

  const base = { actif: true, valeur_cible: null, frequence_hebdo: null };

  it("renvoie [] sans habitude active et sans lire les entrées", async () => {
    const fake = brancher((a) => (a.table === "habitudes" ? { data: [] } : undefined));
    expect(await getHabitudesDuJour(date)).toEqual([]);
    expect(fake.appels.map((a) => a.table)).toEqual(["habitudes"]);
  });

  it("plus de 1000 coches sur un an : la coche du jour est toujours là", async () => {
    const jours = Array.from({ length: 360 }, (_, i) => new Date(Date.UTC(2026, 9, 9 - i)).toISOString().slice(0, 10));
    const ids = [ID, ID2, "33333333-3333-4333-8333-333333333333"];
    // Ordre d'insertion, celui que rend Postgres sans tri : les plus récentes en dernier.
    const entrees = [...jours].reverse().flatMap((date) => ids.map((habitude_id) => ({ habitude_id, date, valeur: 1 })));
    brancher((a) => {
      if (a.table === "habitudes") return { data: ids.map((id) => ({ ...base, id, type: "streak" })) };
      const [, de, jusqua] = (a.modificateurs.find((m) => m[0] === "range") ?? ["range", 0, 999]) as [string, number, number];
      return { data: entrees.slice(de, Math.min(jusqua + 1, de + 1000)) };
    });
    const res = await getHabitudesDuJour(date);
    expect(res.map((h) => [h.entreeDuJour?.date, h.streak])).toEqual(ids.map(() => [date, 360]));
  });

  it("calcule série et entrée du jour", async () => {
    const fake = brancher((a) => {
      if (a.table === "habitudes") {
        return { data: [{ ...base, id: ID, type: "streak" }, { ...base, id: ID2, type: "boolean" }] };
      }
      if (a.table === "habitude_entries") {
        return {
          data: [
            { habitude_id: ID, date: "2026-10-09", valeur: 1 },
            { habitude_id: ID, date: "2026-10-08", valeur: 1 },
            { habitude_id: ID, date: "2026-10-06", valeur: 1 },
          ],
        };
      }
      return undefined;
    });

    const res = await getHabitudesDuJour(date);

    const [streak, simple] = res;
    expect(streak.streak).toBe(2); // 9 et 8 ; le 7 manque
    expect(streak.entreeDuJour).toMatchObject({ date: "2026-10-09", valeur: 1 });
    expect(simple.streak).toBe(0);
    expect(simple.entreeDuJour).toBeNull();

    // Une série réclame un an d'historique.
    const lectureEntrees = fake.appels.find((a) => a.table === "habitude_entries")!;
    expect(lectureEntrees.filtres).toContainEqual(["gte", "date", "2025-10-09"]);
  });

  it("ne lit que le jour demandé quand aucune habitude n'a besoin d'historique", async () => {
    const fake = brancher((a) => (a.table === "habitudes" ? { data: [{ ...base, id: ID, type: "boolean" }] } : { data: [] }));
    await getHabitudesDuJour(date);
    const lectureEntrees = fake.appels.find((a) => a.table === "habitude_entries")!;
    expect(lectureEntrees.filtres).toContainEqual(["gte", "date", date]);
  });

  it("compte les jours faits depuis lundi pour une habitude à fréquence hebdomadaire", async () => {
    brancher((a) => {
      if (a.table === "habitudes") return { data: [{ ...base, id: ID, type: "boolean", frequence_hebdo: 3 }] };
      if (a.table === "habitude_entries") {
        return {
          data: [
            { habitude_id: ID, date: "2026-10-04", valeur: 1 }, // dimanche précédent : hors semaine
            { habitude_id: ID, date: "2026-10-05", valeur: 1 },
            { habitude_id: ID, date: "2026-10-07", valeur: 1 },
            { habitude_id: ID, date: "2026-10-08", valeur: 0 }, // zéro : pas fait
          ],
        };
      }
      return { data: [] };
    });

    const [h] = await getHabitudesDuJour(date);
    expect(h.faitsCetteSemaine).toBe(2);
  });

  // PostgREST ne renvoie jamais plus de 1000 lignes : sans pagination, trois
  // habitudes à série suivies depuis un an perdaient la coche du jour.
  function brancherHistorique(ids: string[], jours: number) {
    const lignes = ids.flatMap((id) =>
      Array.from({ length: jours }, (_, i) => ({ habitude_id: id, date: shiftDate(date, i - jours + 1), valeur: 1 }))
    );
    return brancher((a) => {
      if (a.table === "habitudes") return { data: ids.map((id) => ({ ...base, id, type: "streak" })) };
      const filtre = (op: string) => a.filtres.find((f) => f[0] === op)?.[2];
      const trouvees = lignes.filter(
        (l) =>
          (filtre("in") as string[]).includes(l.habitude_id) &&
          l.date >= (filtre("gte") as string) &&
          l.date <= (filtre("lte") as string)
      );
      const [, de, a2] = (a.modificateurs.find((m) => m[0] === "range") ?? ["range", 0, 999]) as [string, number, number];
      return { data: trouvees.slice(de, Math.min(a2 + 1, de + 1000)) };
    });
  }

  it("garde la coche du jour et les séries au-delà de 1000 entrées", async () => {
    brancherHistorique([ID, ID2, "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"], 300);
    const res = await getHabitudesDuJour(date);
    expect(res.map((h) => h.streak)).toEqual([300, 300, 300, 300]);
    expect(res.every((h) => h.entreeDuJour?.valeur === 1)).toBe(true);
  });

  it("ne bloque pas une série à un an", async () => {
    brancherHistorique([ID], 800);
    expect((await getHabitudesDuJour(date))[0].streak).toBe(800);
  });

  it("lève les erreurs de lecture", async () => {
    brancher((a) => (a.table === "habitudes" ? { error: { message: "habitudes ko" } } : undefined));
    await expect(getHabitudesDuJour(date)).rejects.toThrow("habitudes ko");

    brancher((a) =>
      a.table === "habitudes"
        ? { data: [{ ...base, id: ID, type: "boolean" }] }
        : a.table === "habitude_entries"
          ? { error: { message: "entrées ko" } }
          : undefined
    );
    await expect(getHabitudesDuJour(date)).rejects.toThrow("entrées ko");
  });
});

describe("getHabitudesArchivees", () => {
  it("ne lit que les archivées, la plus récente d'abord, et lève sur erreur", async () => {
    const fake = brancher(() => ({ data: [{ id: ID }] }));
    expect(await getHabitudesArchivees()).toEqual([{ id: ID }]);
    expect(fake.appels[0].filtres).toContainEqual(["eq", "actif", false]);
    brancher(() => ({ error: { message: "ko" } }));
    await expect(getHabitudesArchivees()).rejects.toThrow("ko");
  });
});

describe("getHistoriqueHabitude", () => {
  it("lit les entrées du mois triées par date", async () => {
    const fake = brancher(() => ({ data: [{ date: "2026-10-01" }] }));
    expect(await getHistoriqueHabitude(ID, "2026-10-01", "2026-10-31")).toEqual([{ date: "2026-10-01" }]);
    expect(fake.appels[0].filtres).toEqual([
      ["eq", "habitude_id", ID],
      ["gte", "date", "2026-10-01"],
      ["lte", "date", "2026-10-31"],
    ]);
  });

  it("renvoie [] sans données et lève sur erreur", async () => {
    brancher();
    expect(await getHistoriqueHabitude(ID, "2026-10-01", "2026-10-31")).toEqual([]);
    brancher(() => ({ error: { message: "ko" } }));
    await expect(getHistoriqueHabitude(ID, "2026-10-01", "2026-10-31")).rejects.toThrow("ko");
  });
});
