import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";
import type { DocumentAvecFichiers } from "@/app/actions/documents";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/documents", () => ({ deleteDocument: vi.fn() }));
vi.mock("../DocumentForm", () => ({ DocumentForm: () => null }));
vi.mock("../BoutonDescription", () => ({ BoutonDescription: () => null }));
vi.mock("../BoutonRemettreEnVrac", () => ({ BoutonRemettreEnVrac: () => null }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));

import { deleteDocument } from "@/app/actions/documents";
import { DocumentDetail } from "./DocumentDetail";

const DOCUMENT = {
  id: "doc-1",
  nom: "Facture EDF",
  categorie: null,
  notes: null,
  en_vrac: true,
  created_at: "2026-10-01T10:00:00Z",
  updated_at: "2026-10-01T10:00:00Z",
  fichiers: [],
} as unknown as DocumentAvecFichiers;

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(deleteDocument).mockResolvedValue(undefined);
  render(<DocumentDetail document={DOCUMENT} categories={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  reafficherElement("document", "doc-1");
  vi.clearAllMocks();
});

describe("DocumentDetail : suppression avec annulation différée", () => {
  it("renvoie à la liste tout de suite, sans confirmation ni appel serveur", () => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(push).toHaveBeenCalledWith("/documents");
    expect(deleteDocument).not.toHaveBeenCalled();
    expect(getToasts().find((t) => t.action)?.text).toBe("Document « Facture EDF » supprimé");
  });

  it("« Annuler » n'appelle jamais le serveur", async () => {
    act(() => getToasts().find((t) => t.action)?.action?.onAction());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(deleteDocument).not.toHaveBeenCalled();
  });

  it("la suppression part après le délai, même si l'écran a été quitté", async () => {
    cleanup(); // écran démonté (navigation dans l'app) : le minuteur est au niveau du module
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6100);
    });
    expect(deleteDocument).toHaveBeenCalledWith("doc-1");
  });
});

describe("DocumentDetail : fichiers et modification", () => {
  beforeEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("ne montre plus un fichier en cours de suppression", () => {
    const fichier = (id: string) => ({ id, url: `https://x.test/${id}.pdf`, fichier_type: "pdf", role: null, apercu_url: null });
    render(<DocumentDetail document={{ ...DOCUMENT, fichiers: [fichier("a"), fichier("b")] } as never} categories={[]} />);
    expect(screen.getAllByRole("link", { name: /Ouvrir le PDF/ })).toHaveLength(2);
    act(() => masquerElement("document-fichier", "a"));
    expect(screen.getAllByRole("link", { name: /Ouvrir le PDF/ })).toHaveLength(1);
    act(() => reafficherElement("document-fichier", "a"));
  });

  it("rend le focus à « Modifier » en quittant la modification", () => {
    render(<DocumentDetail document={DOCUMENT} categories={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Modifier" })).toHaveFocus();
  });

  it("Retour ferme la modification sans quitter la fiche", async () => {
    render(<DocumentDetail document={DOCUMENT} categories={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    act(() => {
      window.history.replaceState(null, "");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.getByRole("button", { name: "Modifier" })).toBeInTheDocument();
  });
});
