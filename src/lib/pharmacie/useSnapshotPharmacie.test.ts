import { expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ file: [] as unknown[] }));
const carte = { id: "k1", notion_id: "n1", echeance: "2026-10-01T00:00:00.000Z", intervalle_jours: 0, facilite: 2.5, repetitions: 0, dernier_passage: null };
vi.mock("@/app/actions/pharmacie", () => ({
  getPharmacieSnapshot: async () => ({ matieres: [], chapitres: [], notions: [], cartes: [carte], genereLe: "" }),
}));
vi.mock("@/lib/offline/queue", () => ({
  recupererDepots: async () => {},
  preloadOfflineDb: async () => ({
    pending_actions: { toArray: async () => etat.file },
    cache_lecture: { put: async () => {}, get: async () => undefined },
  }),
}));

import { chargerSnapshot } from "./useSnapshotPharmacie";

it("une lecture serveur en retard garde les notes encore en file", async () => {
  expect((await chargerSnapshot()).cartes[0].repetitions).toBe(0);
  etat.file = [{ module: "pharmacie", action_name: "noterCarte", payload: ["k1", "bien", "2026-10-01T10:00:00.000Z"] }];
  expect((await chargerSnapshot()).cartes[0]).toMatchObject({ repetitions: 1, intervalle_jours: 1 });
});
