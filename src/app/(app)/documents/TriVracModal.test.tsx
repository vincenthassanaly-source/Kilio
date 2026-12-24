import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/documents-vrac", () => ({ analyserDocumentVrac: vi.fn(), appliquerTriVrac: vi.fn() }));

import { analyserDocumentVrac } from "@/app/actions/documents-vrac";
import { TriVracModal } from "./TriVracModal";

const doc = (id: string) => ({ id, nom: `Doc ${id}`, categorie: null, notes: null, en_vrac: true, fichiers: [] }) as never;

function ouvrir() {
  const onIgnores = vi.fn();
  render(<TriVracModal lot={[doc("a"), doc("b"), doc("c")]} categories={["Santé"]} onClose={vi.fn()} onIgnores={onIgnores} />);
  return onIgnores;
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("TriVracModal : analyse interrompue", () => {
  it("s'arrête à la première coupure réseau et laisse le document au prochain tri", async () => {
    vi.mocked(analyserDocumentVrac)
      .mockResolvedValueOnce({ statut: "ok", suggestion: { nom: "Ordonnance", categorie: "Santé" }, doublon: null } as never)
      .mockRejectedValue(new TypeError("Failed to fetch"));
    const onIgnores = ouvrir();

    expect(await screen.findByText(/Connexion perdue/)).toBeInTheDocument();
    expect(analyserDocumentVrac).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/rien n'a été enregistré/)).toBeNull();
    // Ce qui a été lu avant la coupure reste applicable.
    expect(screen.getByRole("button", { name: "Appliquer (1)" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onIgnores).not.toHaveBeenCalled();
  });

  it("met de côté un document que l'analyse refuse, pas celui arrêté par le quota", async () => {
    vi.mocked(analyserDocumentVrac)
      .mockResolvedValueOnce({ statut: "echec", erreur: "Trop volumineux.", quota: false })
      .mockResolvedValueOnce({ statut: "echec", erreur: "Quota atteint.", quota: true });
    const onIgnores = ouvrir();

    expect(await screen.findByText(/Quota Gemini atteint/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onIgnores).toHaveBeenCalledWith(["a"]);
  });
});
