import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  lignes: new Map<string, { id: string; payload: unknown; cree_le: string; erreur?: string }>(),
  brouillon: new Map<string, { cle: string; valeur: unknown }>(),
  enregistrer: vi.fn(),
}));
vi.mock("@/app/actions/musculation", () => ({ enregistrerEntrainement: etat.enregistrer }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    transaction: async (_mode: string, _table: unknown, f: () => Promise<unknown>) => f(),
    musculation_brouillon: {
      get: async (cle: string) => etat.brouillon.get(cle),
      put: async (ligne: { cle: string; valeur: unknown }) => void etat.brouillon.set(ligne.cle, ligne),
    },
    musculation_a_envoyer: {
      orderBy: () => ({ toArray: async () => [...etat.lignes.values()].sort((a, b) => a.cree_le.localeCompare(b.cree_le)) }),
      delete: async (id: string) => void etat.lignes.delete(id),
      update: async (id: string, champs: object) => void Object.assign(etat.lignes.get(id)!, champs),
      count: async () => etat.lignes.size,
    },
  },
}));

import { demarrerBrouillon, EVENEMENT_FILE_SEANCES_MAJ, lireSeancesEnAttente, synchroniserSeances } from "./brouillon";
import { creerBrouillon } from "./seance";

beforeEach(() => {
  etat.lignes.clear();
  etat.brouillon.clear();
  etat.enregistrer.mockReset().mockResolvedValue({ ok: true });
  for (const id of ["1", "2"]) etat.lignes.set(id, { id, payload: { id, nom: "Push A", debutA: "2026-12-22T10:00:00.000Z" }, cree_le: id });
});

describe("synchroniserSeances", () => {
  it("envoie tout et vide la file", async () => {
    expect(await synchroniserSeances()).toEqual({ envoyees: 2, restantes: 0, refus: [] });
  });

  it("sans réseau : s'arrête et garde tout, sans message d'erreur", async () => {
    etat.enregistrer.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await synchroniserSeances()).toEqual({ envoyees: 0, restantes: 2, refus: [] });
    expect(etat.enregistrer).toHaveBeenCalledTimes(1);
  });

  it.each(["An unexpected response was received from the server.", "Connection closed."])(
    "portail Wi-Fi ou déploiement en cours (« %s ») : la séance reste en attente, pas refusée",
    async (message) => {
      etat.enregistrer.mockRejectedValue(new Error(message));
      expect(await synchroniserSeances()).toEqual({ envoyees: 0, restantes: 2, refus: [] });
      expect((await lireSeancesEnAttente()).map((e) => e.erreur)).toEqual([null, null]);
    },
  );

  it("prévient les écrans ouverts quand la file a changé, et seulement alors", async () => {
    const vu = vi.fn();
    window.addEventListener(EVENEMENT_FILE_SEANCES_MAJ, vu);
    etat.enregistrer.mockRejectedValue(new TypeError("Failed to fetch"));
    await synchroniserSeances();
    expect(vu).not.toHaveBeenCalled();
    etat.enregistrer.mockResolvedValue({ ok: false, error: "Durée de séance invalide." });
    await synchroniserSeances();
    expect(vu).toHaveBeenCalledTimes(1);
    window.removeEventListener(EVENEMENT_FILE_SEANCES_MAJ, vu);
  });

  it("une séance que le serveur ne sait pas enregistrer reste, sans retenir la suivante", async () => {
    etat.enregistrer.mockRejectedValueOnce(new Error("boom"));
    expect(await synchroniserSeances()).toMatchObject({ envoyees: 1, restantes: 1 });
    expect(etat.lignes.get("1")?.erreur).toBeTruthy();
  });

  it("deux synchronisations simultanées n'envoient chaque séance qu'une fois", async () => {
    await Promise.all([synchroniserSeances(), synchroniserSeances()]);
    expect(etat.enregistrer).toHaveBeenCalledTimes(2);
  });

  it("débloque une séance restée sur le téléphone parce que son nom avait été vidé", async () => {
    etat.lignes.set("1", { id: "1", payload: { id: "1", nom: " ", debutA: "2026-12-22T10:00:00.000Z" }, cree_le: "1" });
    await synchroniserSeances();
    expect(etat.enregistrer).toHaveBeenCalledWith(expect.objectContaining({ id: "1", nom: "Séance du 22 décembre" }));
  });
});

describe("demarrerBrouillon", () => {
  const seance = (nom: string) =>
    creerBrouillon({ nom, routineId: null, maintenant: "2026-12-22T10:00:00.000Z", exercices: [] });

  it("n'écrase jamais une séance déjà en cours", async () => {
    const premiere = await demarrerBrouillon(seance("Push A"));
    expect(premiere.nom).toBe("Push A");
    expect((await demarrerBrouillon(seance("Pull A"))).id).toBe(premiere.id);
    expect(etat.brouillon.get("courant")?.valeur).toMatchObject({ nom: "Push A" });
  });
});
