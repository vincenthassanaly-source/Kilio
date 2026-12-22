import { expect, it, vi } from "vitest";

const enAttente = [{ id: "s", cree_le: "2026-12-22T11:00:00.000Z", payload: { id: "s", nom: " ", debutA: "2026-12-22T10:00:00.000Z" } }];
vi.mock("@/app/actions/musculation", () => ({ enregistrerEntrainement: vi.fn() }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    musculation_a_envoyer: {
      orderBy: () => ({ toArray: async () => enAttente }),
      delete: async () => {},
      update: async () => {},
      count: async () => 0,
    },
  },
}));

import { enregistrerEntrainement } from "@/app/actions/musculation";
import { synchroniserSeances } from "./brouillon";

it("débloque une séance restée sur le téléphone parce que son nom avait été vidé", async () => {
  vi.mocked(enregistrerEntrainement).mockResolvedValue({ ok: true, data: undefined } as never);
  await synchroniserSeances();
  expect(enregistrerEntrainement).toHaveBeenCalledWith(expect.objectContaining({ nom: "Séance du 22 décembre" }));
});
