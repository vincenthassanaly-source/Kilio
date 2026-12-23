import { beforeEach, describe, expect, it, vi } from "vitest";

// Exécute les Edge Functions elles-mêmes contre une base et un service push en
// mémoire : réservation, panne passagère, passages du cron qui se chevauchent.

type Ligne = Record<string, unknown>;
const etat = vi.hoisted(() => ({
  tables: {} as Record<string, Ligne[]>,
  erreurs: new Set<string>(),
  envois: [] as { endpoint: string; message: Record<string, unknown>; options: Record<string, unknown> }[],
  panne: null as number | null,
  fichiersSupprimes: [] as string[],
  handler: null as null | (() => Promise<Response>),
}));

vi.mock("./web-push-factice", () => ({
  default: {
    setVapidDetails: () => {},
    sendNotification: async (sub: { endpoint: string }, payload: string, options: Record<string, unknown>) => {
      if (etat.panne !== null) throw Object.assign(new Error("push"), { statusCode: etat.panne });
      etat.envois.push({ endpoint: sub.endpoint, message: JSON.parse(payload), options });
    },
  },
}));

vi.mock("@supabase/supabase-js", () => {
  type Filtre = (l: Ligne) => boolean;
  const cmp = (a: unknown, b: unknown) => (a === null || a === undefined ? NaN : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
  function requete(table: string) {
    const filtres: Filtre[] = [];
    let patch: Ligne | null = null;
    let suppr = false;
    let unique = false;
    const r = {
      select: () => r,
      update: (p: Ligne) => ((patch = p), r),
      delete: () => ((suppr = true), r),
      eq: (c: string, v: unknown) => (filtres.push((l) => l[c] === v), r),
      neq: (c: string, v: unknown) =>
        (filtres.push((l) => (typeof l[c] === "object" ? JSON.stringify(l[c]) : l[c]) !== v), r),
      is: (c: string, v: unknown) => (filtres.push((l) => (l[c] ?? null) === v), r),
      not: (c: string) => (filtres.push((l) => (l[c] ?? null) !== null), r),
      lt: (c: string, v: unknown) => (filtres.push((l) => cmp(l[c], v) < 0), r),
      lte: (c: string, v: unknown) => (filtres.push((l) => cmp(l[c], v) <= 0), r),
      gte: (c: string, v: unknown) => (filtres.push((l) => cmp(l[c], v) >= 0), r),
      or: (expr: string) => {
        const m = /^(\w+)\.is\.null,\1\.neq\.(.+)$/.exec(expr)!;
        filtres.push((l) => (l[m[1]] ?? null) === null || l[m[1]] !== m[2]);
        return r;
      },
      single: () => ((unique = true), r),
      maybeSingle: () => ((unique = true), r),
      then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
        Promise.resolve().then(() => {
          if (etat.erreurs.has(table)) return { data: null, error: { message: `panne ${table}` } };
          const lignes = (etat.tables[table] ?? []).filter((l) => filtres.every((f) => f(l)));
          if (patch) {
            // Trigger `set_updated_at` : toute écriture déplace updated_at sur `taches`.
            for (const l of lignes) Object.assign(l, patch, table === "taches" ? { updated_at: new Date().toISOString() } : {});
          }
          if (suppr) etat.tables[table] = (etat.tables[table] ?? []).filter((l) => !lignes.includes(l));
          const data = lignes.map((l) => ({ ...l }));
          return { data: unique ? (data[0] ?? null) : data, error: null };
        }).then(ok, ko),
    };
    return r;
  }
  const storage = {
    from: () => ({
      remove: async (chemins: string[]) => {
        if (etat.erreurs.has("storage")) return { error: { message: "panne storage" } };
        etat.fichiersSupprimes.push(...chemins);
        return { error: null };
      },
    }),
  };
  return { createClient: () => ({ from: requete, storage }) };
});

async function charger(nom: string) {
  vi.resetModules();
  vi.stubGlobal("Deno", { env: { get: () => "x" }, serve: (h: () => Promise<Response>) => (etat.handler = h) });
  await import(`../../../supabase/functions/${nom}/index.ts`);
  return async () => {
    const reponse = await etat.handler!();
    return { statut: reponse.status, corps: (await reponse.json()) as Record<string, unknown> };
  };
}

const heure = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
  etat.envois = [];
  etat.fichiersSupprimes = [];
  etat.erreurs.clear();
  etat.panne = null;
  etat.tables = {
    push_subscriptions: [{ id: "s1", endpoint: "tel", p256dh: "p", auth: "a" }],
    taches: [
      {
        id: "t1", titre: "Appeler", echeance: "2026-12-22", heure: "09:00:00", toute_la_journee: false, fait: false,
        rappel_minutes: 5, rappel_envoye_le: null, rappel_reporte_jusqua: null, updated_at: "2026-12-01T00:00:00Z",
      },
    ],
    evenements: [
      {
        id: "e1", titre: "Dentiste", date: "2026-12-22", heure: "10:00:00", toute_la_journee: false, rappel_minutes: 15,
        rappel_occurrence_envoyee: null, recurrence_frequence: null, recurrence_fin: null, updated_at: "2026-12-01T00:00:00Z",
      },
    ],
    reglages_briefing: [
      { id: 1, actif: true, heure: "07:30:00", dernier_envoi: "2026-12-21", vidage_actif: true, vidage_heure: "21:00:00", vidage_dernier_envoi: null },
    ],
    feuilles_vidage: [],
    rappels_repos: [],
  };
});

describe("envoyer-rappels-taches", () => {
  it("envoie une seule fois, même si deux passages se chevauchent", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    heure("2026-12-22T07:55:10Z"); // 8 h 55 à Paris
    await Promise.all([appeler(), appeler()]);
    await appeler();
    expect(etat.envois.map((e) => e.message)).toEqual([
      { title: "Appeler", body: "dans 5 min (09:00)", url: "/agenda?tache=t1", tacheId: "t1", echeance: "2026-12-22" },
    ]);
  });

  it("rattrape un cron manqué de quelques minutes", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    heure("2026-12-22T08:01:00Z");
    await appeler();
    expect(etat.envois.map((e) => e.message.body)).toEqual(["à 09:00"]);
  });

  it("service push en panne : le rappel d'une tâche repart ensuite, une seule fois", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    heure("2026-12-22T07:55:10Z");
    etat.panne = 503;
    await appeler();
    heure("2026-12-22T07:56:10Z");
    await appeler();
    expect(etat.envois).toHaveLength(0);
    etat.panne = null;
    for (const minute of ["57", "58", "59"]) {
      heure(`2026-12-22T07:${minute}:10Z`);
      await appeler();
    }
    expect(etat.envois.map((e) => [e.message.body, e.message.echeance])).toEqual([["à 09:00", "2026-12-22"]]);
  });

  it("service push en panne : même chose pour un événement", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    etat.tables.taches = [];
    heure("2026-12-22T08:45:10Z");
    etat.panne = 503;
    await appeler();
    etat.panne = null;
    heure("2026-12-22T08:46:10Z");
    await appeler();
    heure("2026-12-22T08:47:10Z");
    await appeler();
    expect(etat.envois.map((e) => e.message.title)).toEqual(["Dentiste"]);
  });

  it("abonnements illisibles : rien n'est réservé, le rappel part à la minute suivante", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    heure("2026-12-22T07:55:10Z");
    etat.erreurs.add("push_subscriptions");
    expect((await appeler()).statut).toBe(500);
    etat.erreurs.clear();
    heure("2026-12-22T07:56:10Z");
    await appeler();
    expect(etat.envois).toHaveLength(1);
  });

  it("événements illisibles : les tâches partent quand même, et l'erreur est signalée", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    heure("2026-12-22T07:55:10Z");
    etat.erreurs.add("evenements");
    expect((await appeler()).statut).toBe(500);
    expect(etat.envois).toHaveLength(1);
  });

  it("un rappel reporté porte l'échéance (garde de « ✓ Fait »)", async () => {
    const appeler = await charger("envoyer-rappels-taches");
    Object.assign(etat.tables.taches[0], { rappel_envoye_le: "2026-12-21T07:55:00Z", rappel_reporte_jusqua: "2026-12-22T07:00:00.000Z" });
    heure("2026-12-22T07:00:10Z");
    await appeler();
    expect(etat.envois[0].message).toMatchObject({ body: "Rappel reporté", echeance: "2026-12-22" });
  });
});

describe("envoyer-briefing-matin", () => {
  it.each(["taches", "push_subscriptions"])("lecture de %s en échec : le briefing part à la minute suivante", async (table) => {
    const appeler = await charger("envoyer-briefing-matin");
    heure("2026-12-22T06:30:10Z");
    etat.erreurs.add(table);
    expect((await appeler()).statut).toBe(500);
    etat.erreurs.clear();
    heure("2026-12-22T06:31:10Z");
    await appeler();
    await appeler();
    expect(etat.envois).toHaveLength(1);
  });
});

describe("envoyer-rappel-vidage", () => {
  it("panne du service push : le rappel repart ; une feuille vide n'est pas une feuille écrite", async () => {
    const appeler = await charger("envoyer-rappel-vidage");
    etat.tables.feuilles_vidage = [{ jour: "2026-12-22", traits: [] }];
    heure("2026-12-22T20:00:10Z");
    etat.panne = 503;
    await appeler();
    etat.panne = null;
    await appeler();
    await appeler();
    expect(etat.envois).toHaveLength(1);
  });

  it("feuille écrite : pas de rappel", async () => {
    const appeler = await charger("envoyer-rappel-vidage");
    etat.tables.feuilles_vidage = [{ jour: "2026-12-22", traits: [{ p: 1 }] }];
    heure("2026-12-22T20:00:10Z");
    await appeler();
    expect(etat.envois).toHaveLength(0);
  });
});

describe("envoyer-rappel-repos", () => {
  it("abonnements illisibles : le repos n'est pas consommé, il sonne au passage suivant", async () => {
    const appeler = await charger("envoyer-rappel-repos");
    etat.tables.rappels_repos = [{ id: "courant", fin_a: "2026-12-22T18:00:00.000Z", titre: "Repos", corps: "", url: "/x", envoye: false }];
    heure("2026-12-22T18:00:00Z");
    etat.erreurs.add("push_subscriptions");
    expect((await appeler()).statut).toBe(500);
    etat.erreurs.clear();
    heure("2026-12-22T18:00:05Z");
    await appeler();
    expect(etat.envois).toHaveLength(1);
  });
});

describe("envoyer-alertes-nutrition", () => {
  it("service push en panne : le rappel de saisie repart, une seule fois", async () => {
    const appeler = await charger("envoyer-alertes-nutrition");
    Object.assign(etat.tables.reglages_briefing[0], {
      alerte_kcal_actif: true, alerte_kcal_dernier_envoi: null,
      rappel_saisie_actif: true, rappel_saisie_heure: "20:00:00", rappel_saisie_dernier_envoi: "2026-12-21",
    });
    heure("2026-12-22T19:00:10Z");
    etat.panne = 503;
    await appeler();
    etat.panne = null;
    await appeler();
    await appeler();
    expect(etat.envois.map((e) => e.message.tag)).toEqual(["rappel-saisie"]);
  });
});

describe("nettoyage-auto", () => {
  beforeEach(() => {
    heure("2026-12-22T05:00:00Z");
    etat.tables.reglages_nettoyage = [{ id: 1, actif: true, delai_jours: 30 }];
    etat.tables.taches = [
      { id: "vieille", termine_le: "2026-11-01T00:00:00Z", tache_images: [{ url: "https://x/storage/v1/object/public/tache-images/vieille/a.jpg" }] },
      { id: "recente", termine_le: "2026-12-20T00:00:00Z", tache_images: [{ url: "https://x/storage/v1/object/public/tache-images/recente/b.jpg" }] },
      { id: "active", termine_le: null, tache_images: [] },
    ];
    etat.tables.courses_items = [{ id: "c", termine_le: "2026-11-01T00:00:00Z" }];
  });

  it("supprime aussi les photos des tâches supprimées, et seulement celles-là", async () => {
    await (await charger("nettoyage-auto"))();
    expect(etat.fichiersSupprimes).toEqual(["vieille/a.jpg"]);
    expect(etat.tables.taches.map((t) => t.id)).toEqual(["recente", "active"]);
  });

  it("Storage en panne : les tâches attendent, le reste est nettoyé", async () => {
    etat.erreurs.add("storage");
    expect((await (await charger("nettoyage-auto"))()).statut).toBe(500);
    expect(etat.tables.taches).toHaveLength(3);
    expect(etat.tables.courses_items).toHaveLength(0);
  });
});
