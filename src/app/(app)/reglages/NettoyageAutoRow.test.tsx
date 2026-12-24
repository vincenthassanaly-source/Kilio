import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NettoyageAutoRow } from "./NettoyageAutoRow";

vi.mock("@/app/actions/nettoyage", () => ({ updateReglagesNettoyage: vi.fn() }));
import { updateReglagesNettoyage } from "@/app/actions/nettoyage";

const reglages = { id: 1, actif: true, delai_jours: 30, derniere_execution: null, updated_at: "2026-10-09T00:00:00Z" };
const NOM = "Nettoyage automatique des éléments terminés";
const champ = () => screen.getByLabelText(/Supprimer les items faits/) as HTMLInputElement;

function saisirDelai(valeur: string) {
  fireEvent.change(champ(), { target: { value: valeur } });
  fireEvent.blur(champ());
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(updateReglagesNettoyage).mockResolvedValue({ ok: true, data: undefined });
});
afterEach(() => cleanup());

describe("NettoyageAutoRow", () => {
  it("double tap sur « Activer le nettoyage » : un seul envoi, un seul retour en arrière", async () => {
    const retour = vi.spyOn(history, "back").mockImplementation(() => {});
    render(<NettoyageAutoRow reglages={{ ...reglages, actif: false }} />);
    fireEvent.click(screen.getByRole("switch", { name: NOM }));
    const confirmer = await screen.findByRole("button", { name: "Activer le nettoyage" });
    fireEvent.click(confirmer);
    fireEvent.click(confirmer);
    await waitFor(() => expect(updateReglagesNettoyage).toHaveBeenCalledWith(true, 30));
    expect(updateReglagesNettoyage).toHaveBeenCalledTimes(1);
    expect(retour).toHaveBeenCalledTimes(1);
    retour.mockRestore();
  });

  it("délai démesuré ramené à dix ans", async () => {
    render(<NettoyageAutoRow reglages={reglages} />);
    saisirDelai("999999999");
    await waitFor(() => expect(updateReglagesNettoyage).toHaveBeenCalledWith(true, 3650));
    expect(champ().value).toBe("3650");
  });

  it("« 07 » devient « 7 »", async () => {
    render(<NettoyageAutoRow reglages={reglages} />);
    saisirDelai("07");
    await waitFor(() => expect(updateReglagesNettoyage).toHaveBeenCalledWith(true, 7));
    expect(champ().value).toBe("7");
  });

  it.each(["", "0", "-3", "1.5"])("délai %j refusé : le précédent revient, rien n'est envoyé", (valeur) => {
    render(<NettoyageAutoRow reglages={reglages} />);
    fireEvent.change(champ(), { target: { value: valeur } });
    expect(screen.getByText(/depuis plus de 30 jours/)).toBeTruthy();
    fireEvent.blur(champ());
    expect(champ().value).toBe("30");
    expect(updateReglagesNettoyage).not.toHaveBeenCalled();
  });
});
