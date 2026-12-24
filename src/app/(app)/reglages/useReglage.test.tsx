import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ActionResult } from "@/lib/actions/result";
import { heureValide, useReglage } from "./useReglage";

vi.mock("@/components/toast/toast-store", () => ({ showToast: vi.fn(), showErrorToast: vi.fn() }));
import { showErrorToast } from "@/components/toast/toast-store";

type Etat = { actif: boolean; heure: string };
const DEPART: Etat = { actif: true, heure: "08:00" };
const OK: ActionResult = { ok: true, data: undefined };
const ECHEC: ActionResult = { ok: false, error: "ko" };

/** Action dont chaque réponse est donnée à la main, dans l'ordre des appels. */
function actionPilotee() {
  const reponses: ((r: ActionResult) => void)[] = [];
  const enregistrer = vi.fn<(e: Etat) => Promise<ActionResult>>(() => new Promise<ActionResult>((resoudre) => reponses.push(resoudre)));
  const repondre = (r: ActionResult) => act(async () => reponses.shift()!(r));
  return { enregistrer, repondre };
}

function monter(enregistrer: (e: Etat) => Promise<ActionResult>, onEnregistre?: (s: Etat, p: Etat) => void) {
  return renderHook(
    ({ serveur }) => useReglage<Etat>({ serveur, enregistrer, valide: (v) => heureValide(v.heure), onEnregistre }),
    { initialProps: { serveur: DEPART } }
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useReglage : gestes rapprochés", () => {
  it("un seul envoi à la fois ; l'échec du premier ne masque pas le second, enregistré", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result } = monter(enregistrer);
    act(() => result.current.demander({ actif: false }));
    act(() => result.current.demander({ heure: "09:00" }));
    expect(enregistrer).toHaveBeenCalledTimes(1);

    await repondre(ECHEC);
    expect(enregistrer).toHaveBeenCalledTimes(2);
    expect(enregistrer).toHaveBeenLastCalledWith({ actif: false, heure: "09:00" });
    await repondre(OK);
    expect(result.current.valeur).toEqual({ actif: false, heure: "09:00" });
    expect(result.current.erreur).toBeNull();
  });

  it("si tout échoue, l'écran revient au dernier état accepté, pas au premier geste refusé", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result } = monter(enregistrer);
    act(() => result.current.demander({ actif: false }));
    act(() => result.current.demander({ heure: "09:00" }));
    await repondre(ECHEC);
    await repondre(ECHEC);
    expect(result.current.valeur).toEqual(DEPART);
    expect(result.current.erreur).toBe("ko");
  });

  it("un aller-retour pendant l'envoi finit sur le dernier choix", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result } = monter(enregistrer);
    act(() => result.current.demander({ actif: false }));
    act(() => result.current.demander({ actif: true }));
    await repondre(OK);
    expect(enregistrer).toHaveBeenLastCalledWith(DEPART);
    await repondre(OK);
    expect(result.current.valeur.actif).toBe(true);
  });

  it("un échec garde l'heure en cours de frappe", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result } = monter(enregistrer);
    act(() => result.current.demander({ actif: false }));
    act(() => result.current.saisir({ heure: "10:30" }));
    await repondre(ECHEC);
    expect(result.current.valeur).toEqual({ actif: true, heure: "10:30" });
  });

  it("après un échec, le même geste peut être retenté", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result } = monter(enregistrer);
    act(() => result.current.demander({ actif: false }));
    await repondre(ECHEC);
    act(() => result.current.demander({ actif: false }));
    await repondre(OK);
    expect(result.current.valeur.actif).toBe(false);
    expect(result.current.erreur).toBeNull();
  });
});

describe("useReglage : saisie", () => {
  it("heure vidée puis interrupteur touché : le geste compte, l'heure est rétablie", async () => {
    const enregistrer = vi.fn(async () => OK);
    const { result } = monter(enregistrer);
    act(() => result.current.saisir({ heure: "" }));
    await act(async () => result.current.demander({ actif: false }));
    expect(enregistrer).toHaveBeenCalledWith({ actif: false, heure: "08:00" });
    expect(result.current.valeur).toEqual({ actif: false, heure: "08:00" });
  });

  it("une heure invalide à la sortie du champ est rétablie sans envoi", () => {
    const enregistrer = vi.fn(async () => OK);
    const { result } = monter(enregistrer);
    act(() => result.current.saisir({ heure: "" }));
    act(() => result.current.demander());
    expect(enregistrer).not.toHaveBeenCalled();
    expect(result.current.valeur.heure).toBe("08:00");
  });

  it("page quittée sans sortir du champ : l'heure choisie est enregistrée", async () => {
    const enregistrer = vi.fn(async () => OK);
    const onEnregistre = vi.fn();
    const { result, unmount } = monter(enregistrer, onEnregistre);
    act(() => result.current.saisir({ heure: "09:15" }));
    unmount();
    await waitFor(() => expect(enregistrer).toHaveBeenCalledWith({ actif: true, heure: "09:15" }));
    await waitFor(() => expect(onEnregistre).toHaveBeenCalled());
  });

  it("page quittée et échec : prévient par un toast", async () => {
    const { result, unmount } = monter(vi.fn(async () => ECHEC));
    act(() => result.current.saisir({ heure: "09:15" }));
    unmount();
    await waitFor(() => expect(showErrorToast).toHaveBeenCalledWith("ko"));
  });

  it("app mise en arrière-plan : l'heure choisie est enregistrée", async () => {
    const enregistrer = vi.fn(async () => OK);
    const { result } = monter(enregistrer);
    act(() => result.current.saisir({ heure: "09:15" }));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(enregistrer).toHaveBeenCalledWith({ actif: true, heure: "09:15" });
  });

  it("page quittée sans rien changer : aucun envoi", () => {
    const enregistrer = vi.fn(async () => OK);
    monter(enregistrer).unmount();
    expect(enregistrer).not.toHaveBeenCalled();
  });
});

describe("useReglage : réglage changé ailleurs", () => {
  it("adopte la nouvelle valeur, que le geste suivant ne réécrit pas", async () => {
    const enregistrer = vi.fn(async () => OK);
    const { result, rerender } = monter(enregistrer);
    rerender({ serveur: { actif: true, heure: "06:45" } });
    expect(result.current.valeur.heure).toBe("06:45");
    await act(async () => result.current.demander({ actif: false }));
    expect(enregistrer).toHaveBeenCalledWith({ actif: false, heure: "06:45" });
  });

  it("garde l'heure en cours de frappe et adopte le reste", () => {
    const { result, rerender } = monter(vi.fn(async () => OK));
    act(() => result.current.saisir({ heure: "10:30" }));
    rerender({ serveur: { actif: false, heure: "06:45" } });
    expect(result.current.valeur).toEqual({ actif: false, heure: "10:30" });
  });

  it("ne touche à rien pendant un envoi", async () => {
    const { enregistrer, repondre } = actionPilotee();
    const { result, rerender } = monter(enregistrer);
    act(() => result.current.demander({ heure: "09:00" }));
    rerender({ serveur: { actif: true, heure: "06:45" } });
    await repondre(OK);
    expect(result.current.valeur.heure).toBe("09:00");
  });
});
