import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeuilleVidage } from "@/app/actions/vidage";
import { aujourdhuiParis } from "@/lib/date/paris";
import type { Trait } from "./traits";

type Ligne = {
  jour: string;
  traits: unknown;
  hauteur: number;
  modifie_le: string;
  a_envoyer: 0 | 1;
  erreur?: string;
  base_inconnue?: 1;
};

// Faux Dexie en mémoire : seule la surface utilisée par local.ts.
const etat = vi.hoisted(() => ({
  lignes: new Map<string, Ligne>(),
  enregistrerFeuille: vi.fn(),
  getFeuille: vi.fn(),
  transactions: 0,
}));

vi.mock("@/lib/offline/db", () => {
  const trier = () => [...etat.lignes.values()].sort((a, b) => (a.jour < b.jour ? -1 : 1));
  return {
    db: {
      // Comme Dexie : une écriture étrangère attend la fin de la transaction.
      transaction: async (_mode: string, _table: unknown, corps: () => Promise<void>) => {
        etat.transactions += 1;
        await corps();
      },
      vidage_feuilles: {
        get: async (jour: string) => etat.lignes.get(jour),
        put: async (l: Ligne) => void etat.lignes.set(l.jour, { ...l }),
        update: async (jour: string, patch: Partial<Ligne>) => {
          const l = etat.lignes.get(jour);
          if (l) etat.lignes.set(jour, { ...l, ...patch });
        },
        delete: async (jour: string) => void etat.lignes.delete(jour),
        toArray: async () => trier(),
        orderBy: () => ({ toArray: async () => trier() }),
      },
    },
  };
});
vi.mock("@/app/actions/vidage", () => ({ enregistrerFeuille: etat.enregistrerFeuille, getFeuille: etat.getFeuille }));

import {
  EVENEMENT_FEUILLES_ENVOYEES,
  EVENEMENT_FEUILLE_FUSIONNEE,
  choisirFeuille,
  compterFeuillesEnAttente,
  ecrireFeuilleLocale,
  fusionnerTraits,
  lireFeuilleLocale,
  memoriserFeuilleServeur,
  synchroniserFeuilles,
} from "./local";

const T: Trait = { e: 1, p: [1, 2, 50, 3, 4, 50] };
const serveur = (traits: Trait[] = [T]): FeuilleVidage => ({
  jour: "2026-10-19",
  traits,
  hauteur: 2500,
  apercuUrl: null,
  updatedAt: "2026-10-19T19:00:00.000Z",
  transcription: null,
});

beforeEach(() => {
  etat.lignes.clear();
  etat.enregistrerFeuille.mockReset();
  etat.enregistrerFeuille.mockResolvedValue({ ok: true, data: { updatedAt: "x" } });
  etat.getFeuille.mockReset();
  etat.getFeuille.mockResolvedValue({ ok: true, data: serveur([]) });
  vi.useRealTimers();
});

describe("écriture locale", () => {
  it("marque la feuille à envoyer et garde les traits", async () => {
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    expect(await lireFeuilleLocale("2026-10-19")).toMatchObject({ traits: [T], hauteur: 2000, a_envoyer: 1 });
    expect(await compterFeuillesEnAttente()).toBe(1);
  });

  it("donne une valeur modifie_le différente à deux écritures dans la même milliseconde", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-19T20:00:00.000Z"));
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    const a = (await lireFeuilleLocale("2026-10-19"))!.modifie_le;
    await ecrireFeuilleLocale("2026-10-19", [T, T], 2000);
    const b = (await lireFeuilleLocale("2026-10-19"))!.modifie_le;
    expect(b).not.toBe(a);
  });
});

describe("memoriserFeuilleServeur", () => {
  it("met en cache la version du serveur", async () => {
    await memoriserFeuilleServeur(serveur());
    expect(await lireFeuilleLocale("2026-10-19")).toMatchObject({ a_envoyer: 0, hauteur: 2500 });
  });

  it("n'écrase jamais des modifications locales non envoyées", async () => {
    await ecrireFeuilleLocale("2026-10-19", [T, T], 3000);
    await memoriserFeuilleServeur(serveur());
    expect(await lireFeuilleLocale("2026-10-19")).toMatchObject({ a_envoyer: 1, hauteur: 3000 });
  });
});

describe("lecture puis écriture dans une même transaction", () => {
  // Sans transaction, un trait écrit entre les deux serait remplacé ou marqué « envoyé » à tort.
  it("pour la mise en cache et pour le marquage « envoyée »", async () => {
    etat.transactions = 0;
    await memoriserFeuilleServeur(serveur());
    expect(etat.transactions).toBe(1);
    await ecrireFeuilleLocale(aujourdhuiParis(), [T], 2000);
    await synchroniserFeuilles();
    expect(etat.transactions).toBe(2);
  });
});

describe("choisirFeuille", () => {
  const local = (a_envoyer: 0 | 1): Parameters<typeof choisirFeuille>[0] => ({
    jour: "2026-10-19",
    traits: [T],
    hauteur: 3000,
    modifie_le: "x",
    a_envoyer,
  });

  it("préfère le local quand il n'est pas encore envoyé", () => {
    expect(choisirFeuille(local(1), serveur([]), 2000)).toMatchObject({ source: "local", hauteur: 3000 });
  });

  it("préfère le serveur quand le local est déjà envoyé", () => {
    expect(choisirFeuille(local(0), serveur(), 2000)).toMatchObject({ source: "serveur", hauteur: 2500 });
  });

  it("retombe sur le cache local hors ligne, puis sur une feuille vide", () => {
    expect(choisirFeuille(local(0), null, 2000).source).toBe("local");
    expect(choisirFeuille(null, null, 2000)).toEqual({ traits: [], hauteur: 2000, source: "vide" });
  });
});

describe("synchroniserFeuilles", () => {
  it("envoie les feuilles en attente dans l'ordre des jours puis les marque envoyées", async () => {
    // Date figée : la synchro purge les feuilles envoyées de plus de 7 jours, le
    // test ne doit donc pas dépendre du jour où il tourne.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-19T20:00:00Z"));
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    await ecrireFeuilleLocale("2026-10-18", [T], 2000);
    const r = await synchroniserFeuilles();
    expect(r).toEqual({ envoyees: 2, restantes: 0, refus: [] });
    expect(etat.enregistrerFeuille.mock.calls.map((c) => c[0])).toEqual(["2026-10-18", "2026-10-19"]);
    expect((await lireFeuilleLocale("2026-10-18"))!.a_envoyer).toBe(0);
  });

  it("annonce l'envoi par un évènement, quel que soit l'appelant, pour rafraîchir le calendrier", async () => {
    // Régression : seule la synchronisation de fond prévenait le calendrier ; quand l'envoi
    // partait en quittant la feuille (aperçu), il restait périmé.
    const ecouteur = vi.fn();
    window.addEventListener(EVENEMENT_FEUILLES_ENVOYEES, ecouteur);
    try {
      await synchroniserFeuilles();
      expect(ecouteur).not.toHaveBeenCalled();

      await ecrireFeuilleLocale("2026-10-19", [T], 2000);
      await synchroniserFeuilles();
      expect(ecouteur).toHaveBeenCalledTimes(1);

      await synchroniserFeuilles();
      expect(ecouteur).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(EVENEMENT_FEUILLES_ENVOYEES, ecouteur);
    }
  });

  it("s'arrête sur une erreur réseau et garde tout en attente", async () => {
    await ecrireFeuilleLocale("2026-10-18", [T], 2000);
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    etat.enregistrerFeuille.mockRejectedValue(new Error("Failed to fetch"));
    const r = await synchroniserFeuilles();
    expect(r.envoyees).toBe(0);
    expect(r.restantes).toBe(2);
    expect(etat.enregistrerFeuille).toHaveBeenCalledTimes(1);
  });

  it("garde une feuille refusée avec son message et continue avec les suivantes", async () => {
    await ecrireFeuilleLocale("2026-10-18", [T], 2000);
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    etat.enregistrerFeuille.mockResolvedValueOnce({ ok: false, error: "Feuille invalide." });
    const r = await synchroniserFeuilles();
    expect(r).toEqual({ envoyees: 1, restantes: 1, refus: ["Feuille invalide."] });
    expect(await lireFeuilleLocale("2026-10-18")).toMatchObject({ a_envoyer: 1, erreur: "Feuille invalide." });
  });

  it("une feuille que le serveur ne sait pas enregistrer ne bloque pas les jours suivants", async () => {
    await ecrireFeuilleLocale("2026-10-18", [T], 2000);
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    etat.enregistrerFeuille.mockRejectedValueOnce(new Error("An unexpected response was received from the server."));
    expect(await synchroniserFeuilles()).toMatchObject({ envoyees: 1, restantes: 1 });
    expect(await lireFeuilleLocale("2026-10-18")).toMatchObject({ a_envoyer: 1 });
  });

  it("laisse en attente une feuille modifiée pendant son envoi", async () => {
    await ecrireFeuilleLocale("2026-10-19", [T], 2000);
    etat.enregistrerFeuille.mockImplementation(async () => {
      await ecrireFeuilleLocale("2026-10-19", [T, T], 2000);
      return { ok: true, data: { updatedAt: "x" } };
    });
    const r = await synchroniserFeuilles();
    expect(r.restantes).toBe(1);
    expect((await lireFeuilleLocale("2026-10-19"))!.traits).toHaveLength(2);
  });

  it("purge les feuilles déjà envoyées et anciennes, jamais celles en attente", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-19T20:00:00Z"));
    etat.lignes.set("2026-09-01", { jour: "2026-09-01", traits: [], hauteur: 2000, modifie_le: "x", a_envoyer: 0 });
    etat.lignes.set("2026-09-02", { jour: "2026-09-02", traits: [], hauteur: 2000, modifie_le: "x", a_envoyer: 1 });
    etat.enregistrerFeuille.mockResolvedValue({ ok: false, error: "refus" });
    await synchroniserFeuilles();
    expect(etat.lignes.has("2026-09-01")).toBe(false);
    expect(etat.lignes.has("2026-09-02")).toBe(true);
  });
});

// C-1 (audit 2026-11-07) : une feuille ouverte alors que le serveur n'a pas répondu (et sans copie
// locale) part d'un état « inconnu ». Son envoi ne doit jamais écraser ce que le serveur contient.
describe("base inconnue : fusion avant envoi", () => {
  const T2: Trait = { e: 2, p: [10, 20, 50, 30, 40, 50] };
  const T3: Trait = { e: 3, p: [5, 6, 50, 7, 8, 50] };

  it("fusionnerTraits : traits du serveur d'abord, puis ceux de la feuille locale qui n'y sont pas déjà", () => {
    expect(fusionnerTraits([T2], [T])).toEqual([T2, T]);
    expect(fusionnerTraits([T, T2], [T2, T3])).toEqual([T, T2, T3]);
    expect(fusionnerTraits([], [T])).toEqual([T]);
    expect(fusionnerTraits([T], [])).toEqual([T]);
  });

  it("marque la copie locale « base inconnue » seulement quand on le demande", async () => {
    await ecrireFeuilleLocale("2026-10-19", [T], 2500, true);
    expect((await lireFeuilleLocale("2026-10-19"))?.base_inconnue).toBe(1);
    await ecrireFeuilleLocale("2026-10-20", [T], 2500);
    expect((await lireFeuilleLocale("2026-10-20"))?.base_inconnue).toBeUndefined();
  });

  it("relit le serveur et envoie l'union, sans écraser ce qu'il contenait", async () => {
    // Jour récent : la purge supprime les feuilles envoyées de plus de 7 jours.
    const jourRecent = aujourdhuiParis();
    etat.getFeuille.mockResolvedValue({ ok: true, data: serveur([T2]) });
    await ecrireFeuilleLocale(jourRecent, [T], 2500, true);

    const recus: unknown[] = [];
    window.addEventListener(EVENEMENT_FEUILLE_FUSIONNEE, (e) => recus.push((e as CustomEvent).detail), { once: true });
    const bilan = await synchroniserFeuilles();

    expect(etat.getFeuille).toHaveBeenCalledWith(jourRecent);
    expect(etat.enregistrerFeuille).toHaveBeenCalledWith(jourRecent, [T2, T], 2500);
    expect(bilan.restantes).toBe(0);
    const ligne = await lireFeuilleLocale(jourRecent);
    expect(ligne?.a_envoyer).toBe(0);
    expect(ligne?.base_inconnue).toBeUndefined();
    expect(ligne?.traits).toEqual([T2, T]);
    // La feuille ouverte à l'écran est prévenue pour intégrer les traits du serveur.
    expect(recus).toEqual([{ jour: jourRecent, traits: [T2, T] }]);
  });

  it("n'envoie rien tant que le serveur n'a pas pu être relu (réseau) : tout reste en attente", async () => {
    etat.getFeuille.mockRejectedValue(new Error("Failed to fetch"));
    await ecrireFeuilleLocale("2026-10-19", [T], 2500, true);

    const bilan = await synchroniserFeuilles();

    expect(etat.enregistrerFeuille).not.toHaveBeenCalled();
    expect(bilan.restantes).toBe(1);
    expect((await lireFeuilleLocale("2026-10-19"))?.base_inconnue).toBe(1);
  });

  it("n'envoie rien si le serveur refuse la lecture, et garde la feuille avec le message", async () => {
    etat.getFeuille.mockResolvedValue({ ok: false, error: "Session expirée." });
    await ecrireFeuilleLocale("2026-10-19", [T], 2500, true);

    const bilan = await synchroniserFeuilles();

    expect(etat.enregistrerFeuille).not.toHaveBeenCalled();
    expect(bilan.restantes).toBe(1);
    expect(bilan.refus).toContain("Session expirée.");
    expect((await lireFeuilleLocale("2026-10-19"))?.erreur).toBe("Session expirée.");
  });

  it("ne relit pas le serveur pour une feuille dont la base est connue (comportement inchangé)", async () => {
    await ecrireFeuilleLocale("2026-10-19", [T], 2500);

    await synchroniserFeuilles();

    expect(etat.getFeuille).not.toHaveBeenCalled();
    expect(etat.enregistrerFeuille).toHaveBeenCalledWith("2026-10-19", [T], 2500);
  });

  it("si la feuille est modifiée pendant l'envoi, elle reste à envoyer (et ne duplique rien au passage suivant)", async () => {
    etat.getFeuille.mockResolvedValue({ ok: true, data: serveur([T2]) });
    await ecrireFeuilleLocale("2026-10-19", [T], 2500, true);
    etat.enregistrerFeuille.mockImplementationOnce(async () => {
      await ecrireFeuilleLocale("2026-10-19", [T, T3], 2500, true);
      return { ok: true, data: { updatedAt: "x" } };
    });

    const premier = await synchroniserFeuilles();
    expect(premier.restantes).toBe(1);

    // Le serveur contient maintenant [T2, T] : la deuxième passe n'ajoute que T3.
    etat.getFeuille.mockResolvedValue({ ok: true, data: serveur([T2, T]) });
    await synchroniserFeuilles();
    expect(etat.enregistrerFeuille).toHaveBeenLastCalledWith("2026-10-19", [T2, T, T3], 2500);
  });
});
