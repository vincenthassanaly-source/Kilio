import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  lignes: new Map<string, { id: string; payload: unknown; cree_le: string; erreur?: string }>(),
  enregistrer: vi.fn(),
}));
vi.mock("@/app/actions/musculation", () => ({ enregistrerEntrainement: etat.enregistrer }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    musculation_a_envoyer: {
      orderBy: () => ({ toArray: async () => [...etat.lignes.values()].sort((a, b) => a.cree_le.localeCompare(b.cree_le)) }),
      delete: async (id: string) => void etat.lignes.delete(id),
      update: async (id: string, champs: object) => void Object.assign(etat.lignes.get(id)!, champs),
      count: async () => etat.lignes.size,
    },
  },
}));

import { synchroniserSeances } from "./brouillon";

beforeEach(() => {
  etat.lignes.clear();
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
