import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { ResultatOrdre } from "./ordre";
import { MESSAGE_ORDRE_HORS_LIGNE, MESSAGE_ORDRE_PERIME, useOrdreEnregistre } from "./useOrdreEnregistre";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/toast/toast-store", () => ({ showErrorToast: toast }));

type Envoi = { liste: string[]; base: string[]; ok: (r?: ResultatOrdre) => Promise<void>; ko: (e?: Error) => Promise<void> };
let envois: Envoi[];
const enregistrer = (liste: string[], base: string[]) =>
  new Promise<ResultatOrdre>((resolve, reject) => {
    envois.push({
      liste,
      base,
      ok: (r = { statut: "enregistre" }) => act(async () => resolve(r)),
      ko: (e = new Error("boum")) => act(async () => reject(e)),
    });
  });

const A = ["a", "b", "c"];
const B = ["b", "a", "c"];
const C = ["c", "b", "a"];
const D = ["c", "a", "b"];

beforeEach(() => {
  envois = [];
  toast.mockClear();
});
afterEach(cleanup);

function monter() {
  const vue = renderHook(({ initial }) => useOrdreEnregistre(initial, enregistrer, "Échec"), { initialProps: { initial: A } });
  return {
    ...vue,
    liste: () => vue.result.current[0],
    changer: (l: string[]) => act(async () => vue.result.current[1](l)),
  };
}

describe("useOrdreEnregistre", () => {
  it("affiche tout de suite, et envoie un geste à la fois avec le dernier ordre confirmé", async () => {
    const h = monter();
    await h.changer(B);
    await h.changer(C);
    expect(h.liste()).toEqual(C);
    expect(envois).toHaveLength(1);
    expect(envois[0].base).toEqual(A);
    await envois[0].ok();
    expect(envois[1]).toMatchObject({ liste: C, base: B });
    await envois[1].ok();
    expect(h.liste()).toEqual(C);
    expect(toast).not.toHaveBeenCalled();
  });

  it("deux échecs de suite : retour à l'ordre enregistré, un seul message", async () => {
    const h = monter();
    await h.changer(B);
    await h.changer(C);
    await envois[0].ko();
    expect(h.liste()).toEqual(C);
    await envois[1].ko();
    expect(h.liste()).toEqual(A);
    expect(toast.mock.calls).toEqual([["Échec"]]);
  });

  it("un échec rattrapé par le geste suivant ne dit rien", async () => {
    const h = monter();
    await h.changer(B);
    await h.changer(C);
    await envois[0].ko();
    expect(envois[1].base).toEqual(A);
    await envois[1].ok();
    expect(h.liste()).toEqual(C);
    expect(toast).not.toHaveBeenCalled();
  });

  it("hors ligne : le message le dit", async () => {
    const h = monter();
    await h.changer(B);
    await envois[0].ko(new TypeError("Failed to fetch"));
    expect(h.liste()).toEqual(A);
    expect(toast).toHaveBeenCalledWith(MESSAGE_ORDRE_HORS_LIGNE);
  });

  it("écran périmé : l'ordre de la base s'affiche et les gestes déjà en file ne partent pas", async () => {
    const h = monter();
    await h.changer(B);
    await h.changer(C);
    await envois[0].ok({ statut: "perime", actuel: D });
    expect(h.liste()).toEqual(D);
    expect(envois).toHaveLength(1);
    expect(toast.mock.calls).toEqual([[MESSAGE_ORDRE_PERIME]]);
    await h.changer(A);
    expect(envois[1].base).toEqual(D);
  });

  it("nouvel ordre reçu du serveur : affiché, et pris comme base du geste suivant", async () => {
    const h = monter();
    h.rerender({ initial: D });
    expect(h.liste()).toEqual(D);
    await h.changer(B);
    expect(envois[0].base).toEqual(D);
  });

  it("un ordre reçu pendant un enregistrement ne remplace pas le geste en cours", async () => {
    const h = monter();
    await h.changer(B);
    h.rerender({ initial: D });
    expect(h.liste()).toEqual(B);
    await envois[0].ok();
    expect(h.liste()).toEqual(B);
  });
});
