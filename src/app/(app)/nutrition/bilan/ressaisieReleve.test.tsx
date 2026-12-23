import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/sante", () => ({ enregistrerMesure: vi.fn(), supprimerMesure: vi.fn() }));

import { enregistrerMesure, supprimerMesure } from "@/app/actions/sante";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { reafficherElement } from "@/lib/actions/elementsMasques";
import { PeseeForm } from "./PeseeForm";
import { ReleveListe } from "./ReleveListe";

const JOUR = "2026-11-13";
const MESURES = [{ date: JOUR, poids_kg: 82.4, tour_taille_cm: 91 }];
const releves = () => screen.queryAllByRole("listitem").length;

const attendre = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function ressaisir() {
  fireEvent.change(screen.getByLabelText("Poids (kg)"), { target: { value: "81" } });
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  await attendre(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(enregistrerMesure).mockResolvedValue({ ok: true, data: undefined });
  vi.mocked(supprimerMesure).mockResolvedValue({ ok: true, data: undefined });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PeseeForm today={JOUR} mesures={MESURES} compact />
      <ReleveListe mesures={MESURES} />
    </QueryClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: /^Supprimer le relevé/ }));
  expect(releves()).toBe(0);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  reafficherElement("mesure", JOUR);
  vi.clearAllMocks();
});

describe("Relevé supprimé puis ressaisi à la même date", () => {
  it("pendant le délai : l'ancien part avant, le nouveau n'est pas effacé ensuite", async () => {
    await ressaisir();
    expect(supprimerMesure).toHaveBeenCalledTimes(1);
    expect(vi.mocked(supprimerMesure).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(enregistrerMesure).mock.invocationCallOrder[0]
    );
    expect(releves()).toBe(1);
    await attendre(10_000);
    expect(supprimerMesure).toHaveBeenCalledTimes(1);
  });

  it("après le délai : le nouveau relevé est visible", async () => {
    await attendre(6100);
    await ressaisir();
    expect(supprimerMesure).toHaveBeenCalledTimes(1);
    expect(releves()).toBe(1);
  });

  it("après « Annuler » : la ressaisie complète le relevé sans rien supprimer", async () => {
    act(() => getToasts().find((t) => t.action)?.action?.onAction());
    await ressaisir();
    expect(supprimerMesure).not.toHaveBeenCalled();
    expect(enregistrerMesure).toHaveBeenCalledTimes(1);
  });

  it("suppression impossible : rien n'est enregistré, l'ancien relevé revient", async () => {
    vi.mocked(supprimerMesure).mockResolvedValue({ ok: false, error: "Réessaie." });
    await ressaisir();
    expect(enregistrerMesure).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Réessaie.");
    expect(releves()).toBe(1);
  });
});
