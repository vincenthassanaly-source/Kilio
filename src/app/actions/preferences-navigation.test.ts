import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ single: vi.fn(), update: vi.fn(), updateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({
  updateTag: m.updateTag,
  revalidatePath: m.revalidatePath,
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single: m.single }) }),
      update: (valeurs: unknown) => ({ eq: async () => m.update(valeurs) }),
    }),
  }),
}));

import { NAV_ITEMS } from "@/lib/navigation/registry";
import { updateModulesBarreBasse, updateOrdreGrillePlus } from "./preferences-navigation";

const defaut = NAV_ITEMS.map((i) => i.href);
const perso = [...defaut].reverse();
const deplace = [defaut[1], defaut[0], ...defaut.slice(2)];
const barre = ["/", "/agenda", "/taches", "/notes"];

function base(ordre_grille_plus: string[], modules_barre_basse = barre) {
  m.single.mockResolvedValue({ data: { ordre_grille_plus, modules_barre_basse }, error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.update.mockReturnValue({ error: null });
});

describe("updateOrdreGrillePlus", () => {
  it("enregistre quand la base correspond à l'écran", async () => {
    base(defaut);
    expect(await updateOrdreGrillePlus(deplace, defaut)).toEqual({ statut: "enregistre" });
    expect(m.update).toHaveBeenCalledWith({ ordre_grille_plus: deplace });
    expect(m.updateTag).toHaveBeenCalled();
  });

  it("ordre par défaut affiché pendant une panne : l'ordre personnalisé n'est pas écrasé", async () => {
    base(perso);
    expect(await updateOrdreGrillePlus(deplace, defaut)).toEqual({ statut: "perime", actuel: perso });
    expect(m.update).not.toHaveBeenCalled();
    expect(m.updateTag).toHaveBeenCalled();
  });

  it("renvoi d'un geste déjà enregistré : accepté", async () => {
    base(deplace);
    expect(await updateOrdreGrillePlus(deplace, defaut)).toEqual({ statut: "enregistre" });
  });

  it("page ouverte avant ce changement (pas de base) : enregistre comme avant", async () => {
    base(perso);
    expect(await updateOrdreGrillePlus(deplace)).toEqual({ statut: "enregistre" });
  });

  it("ligne absente ou base en erreur : échec, jamais un faux succès", async () => {
    m.single.mockResolvedValue({ data: null, error: { message: "0 rows" } });
    await expect(updateOrdreGrillePlus(deplace, defaut)).rejects.toThrow("0 rows");
    base(defaut);
    m.update.mockReturnValue({ error: { message: "panne" } });
    await expect(updateOrdreGrillePlus(deplace, defaut)).rejects.toThrow("panne");
  });
});

describe("updateModulesBarreBasse", () => {
  const suivante = ["/", "/courses", "/taches", "/notes"];

  it("enregistre, ou rend la barre réelle si l'écran était périmé", async () => {
    base(defaut);
    expect(await updateModulesBarreBasse(suivante, barre)).toEqual({ statut: "enregistre" });
    expect(m.update).toHaveBeenCalledWith({ modules_barre_basse: suivante });
    m.update.mockClear();
    const autre = ["/", "/films", "/taches", "/notes"];
    base(defaut, autre);
    expect(await updateModulesBarreBasse(suivante, barre)).toEqual({ statut: "perime", actuel: autre });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuse une barre qui n'a pas 4 emplacements", async () => {
    await expect(updateModulesBarreBasse(["/"], barre)).rejects.toThrow();
  });
});
