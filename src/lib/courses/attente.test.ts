import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { getCoursesItems } from "@/app/actions/courses";
import { queryKeys } from "@/lib/query/keys";
import { appliquerActionsEnAttente, lireCourses, reappliquerActionsEnAttente, type ActionCoursesEnAttente } from "./attente";
import { estIdTemporaire } from "./compute";

const etat = vi.hoisted(() => ({ file: [] as unknown[], panne: false }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    pending_actions: {
      orderBy: () => ({
        toArray: async () => {
          if (etat.panne) throw new Error("IndexedDB indisponible");
          return etat.file;
        },
      }),
    },
  },
}));
vi.mock("@/app/actions/courses", () => ({ getCoursesItems: vi.fn() }));

const article = (id: string, libelle: string, coche = false) => ({
  id,
  libelle,
  coche,
  termine_le: null,
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
});
let prochainId = 1;
const action = (action_name: string, ...payload: unknown[]): ActionCoursesEnAttente => ({
  id: prochainId++,
  module: "courses",
  action_name,
  payload,
  created_at: "2026-12-23T10:00:00.000Z",
});

beforeEach(() => {
  etat.file = [];
  etat.panne = false;
  prochainId = 1;
});

describe("appliquerActionsEnAttente", () => {
  const items = [article("a", "Lait"), article("b", "Pain"), article("c", "Sel", true)];

  it("rejoue coche, renommage et suppression dans l'ordre de la file", () => {
    const resultat = appliquerActionsEnAttente(items, [
      action("toggleCourseItem", "a", true),
      action("updateCourseItem", "a", "Lait entier"),
      action("deleteCourseItem", "b"),
    ]);
    expect(resultat.map((i) => [i.id, i.libelle, i.coche])).toEqual([
      ["a", "Lait entier", true],
      ["c", "Sel", true],
    ]);
  });

  it("garde un ajout en file, avec un id temporaire stable, et remet à prendre un article pris", () => {
    const file = [action("ajouterArticlesCourses", ["Farine", "sel", "Lait"])];
    const resultat = appliquerActionsEnAttente(items, file);
    const farine = resultat.find((i) => i.libelle === "Farine")!;
    expect(estIdTemporaire(farine.id)).toBe(true);
    expect(appliquerActionsEnAttente(items, file).find((i) => i.libelle === "Farine")!.id).toBe(farine.id);
    expect(resultat.find((i) => i.id === "c")!.coche).toBe(false);
    expect(resultat).toHaveLength(4);
  });

  it("ne double pas un ajout déjà affiché", () => {
    const affiches = [article("temp-1", "Farine"), ...items];
    expect(appliquerActionsEnAttente(affiches, [action("ajouterArticlesCourses", ["Farine"])])).toBe(affiches);
  });

  it("suppression groupée puis « Annuler » : les articles sont là", () => {
    const resultat = appliquerActionsEnAttente(items, [
      action("deleteCourseItems", ["a", "c"]),
      action("restoreCourseItems", [items[0], items[2]]),
    ]);
    expect(resultat.map((i) => i.id).sort()).toEqual(["a", "b", "c"]);
  });

  it("renvoie la même liste quand rien ne change ou pour un autre module", () => {
    expect(appliquerActionsEnAttente(items, [action("toggleCourseItem", "c", true)])).toBe(items);
    expect(appliquerActionsEnAttente(items, [{ ...action("deleteCourseItem", "a"), module: "notes" }])).toBe(items);
  });
});

describe("lireCourses", () => {
  it("complète la lecture du serveur par la file", async () => {
    vi.mocked(getCoursesItems).mockResolvedValue([article("a", "Lait")]);
    etat.file = [action("deleteCourseItem", "a")];
    expect(await lireCourses()).toEqual([]);
  });

  it("rend la liste du serveur si la base locale est indisponible", async () => {
    vi.mocked(getCoursesItems).mockResolvedValue([article("a", "Lait")]);
    etat.panne = true;
    expect(await lireCourses()).toHaveLength(1);
  });
});

describe("reappliquerActionsEnAttente", () => {
  it("complète les données du rendu serveur sans les dire plus fraîches", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKeys.courses, [article("a", "Lait")], { updatedAt: 1000 });
    etat.file = [action("toggleCourseItem", "a", true)];
    await reappliquerActionsEnAttente(qc);
    expect(qc.getQueryData<{ coche: boolean }[]>(queryKeys.courses)![0].coche).toBe(true);
    expect(qc.getQueryState(queryKeys.courses)!.dataUpdatedAt).toBe(1000);
  });

  it("laisse la main au geste en cours d'envoi, plus récent que la file", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKeys.courses, [article("a", "Lait")]);
    etat.file = [action("toggleCourseItem", "a", true)];
    void qc
      .getMutationCache()
      .build(qc, { mutationKey: ["courses", "toggle"], mutationFn: () => new Promise(() => {}) })
      .execute(undefined);
    await reappliquerActionsEnAttente(qc);
    expect(qc.getQueryData<{ coche: boolean }[]>(queryKeys.courses)![0].coche).toBe(false);
  });
});
