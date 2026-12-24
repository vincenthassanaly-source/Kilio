import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Server Actions et rendu PDF (pdfjs) : inutiles pour tester les champs du formulaire.
vi.mock("@/app/actions/documents", () => ({
  createDocument: vi.fn(),
  updateDocument: vi.fn(),
  deleteDocumentFichier: vi.fn(),
}));
vi.mock("@/lib/pdf/apercuPdf", () => ({ estPdf: vi.fn(), genererApercuPdf: vi.fn() }));

import { createDocument } from "@/app/actions/documents";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { reafficherElement } from "@/lib/actions/elementsMasques";
import { DocumentForm } from "./DocumentForm";

const CATEGORIES = ["Identité", "Logement", "Santé"];

function documentAvecFichiers(fichiers: Record<string, unknown>[]) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    nom: "Carte d'identité",
    categorie: "Identité",
    notes: null,
    en_vrac: false,
    created_at: "2026-10-29T10:00:00Z",
    updated_at: "2026-10-29T10:00:00Z",
    fichiers,
  } as never;
}

const FICHIER_RECTO = {
  id: "f1",
  document_id: "11111111-1111-4111-8111-111111111111",
  url: "https://stockage.test/storage/v1/object/public/documents-fichiers/recto.jpg",
  fichier_type: "image",
  ordre: 0,
  role: "recto",
  apercu_url: null,
  created_at: "2026-10-29T10:00:00Z",
};

function champ(name: string) {
  return document.querySelector(`[name="${name}"]`);
}

afterEach(cleanup);

describe("DocumentForm : envoi et suppressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    vi.useRealTimers();
    for (const t of [...getToasts()]) dismissToast(t.id);
    reafficherElement("document-fichier", "f1");
  });

  function soumettre() {
    fireEvent.submit(champ("nom")!.closest("form")!);
  }

  it("garde le même identifiant d'un essai à l'autre, et en change après un succès", async () => {
    const onDone = vi.fn();
    vi.mocked(createDocument)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({ error: null });
    render(<DocumentForm categories={CATEGORIES} onDone={onDone} />);
    fireEvent.change(champ("nom")!, { target: { value: "Bail" } });

    soumettre();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    soumettre();
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    soumettre();
    await waitFor(() => expect(createDocument).toHaveBeenCalledTimes(3));

    const ids = vi.mocked(createDocument).mock.calls.map(([, f]) => f.get("brouillon_id"));
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });

  it("annonce l'échec d'un envoi dont le formulaire a été refermé", async () => {
    let refuser: (e: Error) => void = () => {};
    vi.mocked(createDocument).mockReturnValue(new Promise((_, ko) => (refuser = ko)));
    const { unmount } = render(<DocumentForm categories={CATEGORIES} />);
    fireEvent.change(champ("nom")!, { target: { value: "Bail" } });
    soumettre();
    await waitFor(() => expect(createDocument).toHaveBeenCalled());
    unmount();
    await act(async () => refuser(new Error("boum")));

    await waitFor(() => expect(getToasts()).toHaveLength(1));
    expect(getToasts()[0]).toMatchObject({ tone: "error" });
    expect(getToasts()[0].text).toContain("« Bail » n'a pas été enregistré");
  });

  it("un fichier supprimé reste caché si le formulaire est refermé puis rouvert pendant le délai", () => {
    vi.useFakeTimers();
    const doc = documentAvecFichiers([FICHIER_RECTO]);
    const { unmount } = render(<DocumentForm document={doc} categories={CATEGORIES} />);
    expect(champ("fichier_recto")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Supprimer le recto" }));
    expect(champ("fichier_recto")).toBeEnabled();

    unmount();
    render(<DocumentForm document={doc} categories={CATEGORIES} />);
    expect(screen.queryByRole("button", { name: "Supprimer le recto" })).toBeNull();

    // « Annuler » : l'emplacement est de nouveau occupé, un second recto ne part pas.
    act(() => getToasts().find((t) => t.action)?.action?.onAction());
    expect(screen.getByRole("button", { name: "Supprimer le recto" })).toBeInTheDocument();
    expect(champ("fichier_recto")).toBeDisabled();
  });

  it("montre aussi un second recto, donc supprimable", () => {
    render(
      <DocumentForm
        document={documentAvecFichiers([FICHIER_RECTO, { ...FICHIER_RECTO, id: "f9", ordre: 1 }])}
        categories={CATEGORIES}
      />
    );
    // Caché en mode « Document », le même fichier y figure aussi : on compte l'emplacement hors recto/verso.
    const bloc = champ("fichier_recto")!.closest("div.flex-wrap")!.parentElement!;
    expect(bloc.querySelectorAll('button[aria-label="Supprimer ce fichier"]')).toHaveLength(1);
  });

  it("deux formulaires affichés ensemble n'ont pas le même champ recto", () => {
    render(
      <>
        <DocumentForm categories={CATEGORIES} />
        <DocumentForm categories={CATEGORIES} />
      </>
    );
    const [a, b] = Array.from(document.querySelectorAll('[name="fichier_recto"]'));
    expect(a.id).not.toBe(b.id);
  });
});

describe("DocumentForm", () => {
  it("garde le champ fichier requis focalisable (sr-only, pas display:none) pour que l'oubli soit signalé", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    const fichiers = champ("fichiers") as HTMLInputElement;
    expect(fichiers).toBeRequired();
    expect(fichiers).toHaveClass("sr-only");
    expect(fichiers).not.toHaveClass("hidden");
  });

  it("n'a plus de champ étiquette, échéance ni mois concerné, et garde nom, catégorie et notes", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    expect(screen.queryByLabelText(/étiquette/i)).toBeNull();
    expect(screen.queryByLabelText(/échéance/i)).toBeNull();
    expect(screen.queryByLabelText(/mois concerné/i)).toBeNull();
    expect(champ("etiquette_id")).toBeNull();
    expect(champ("date_echeance")).toBeNull();
    expect(champ("periode_mois")).toBeNull();

    expect(screen.getByLabelText("Nom")).toBeInTheDocument();
    expect(screen.getByLabelText(/Catégorie/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Notes/)).toBeInTheDocument();
  });

  it("liste les catégories dans le menu", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    const options = Array.from((screen.getByLabelText(/Catégorie/) as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options).toEqual(["Sans catégorie", "Identité", "Logement", "Santé"]);
  });

  it("propose « Document » par défaut : un sélecteur de plusieurs fichiers, pas de recto/verso", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    expect(screen.getByRole("button", { name: "Document" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Recto / verso" })).toHaveAttribute("aria-pressed", "false");
    expect(champ("fichiers")).toBeEnabled();
    expect(champ("fichier_recto")).toBeDisabled();
    expect(champ("fichier_verso")).toBeDisabled();
  });

  it("passe en « Recto / verso » : deux emplacements dédiés à la place du sélecteur libre", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    fireEvent.click(screen.getByRole("button", { name: "Recto / verso" }));

    expect(screen.getByRole("button", { name: "Recto / verso" })).toHaveAttribute("aria-pressed", "true");
    expect(champ("fichier_recto")).toBeEnabled();
    expect(champ("fichier_verso")).toBeEnabled();
    expect(champ("fichiers")).toBeDisabled();
  });

  it("revient à « Document » et retrouve le sélecteur libre", () => {
    render(<DocumentForm categories={CATEGORIES} />);

    fireEvent.click(screen.getByRole("button", { name: "Recto / verso" }));
    fireEvent.click(screen.getByRole("button", { name: "Document" }));

    expect(champ("fichiers")).toBeEnabled();
    expect(champ("fichier_recto")).toBeDisabled();
  });

  it("présélectionne « Recto / verso » quand le document a déjà un fichier recto", () => {
    render(<DocumentForm document={documentAvecFichiers([FICHIER_RECTO])} categories={CATEGORIES} />);

    expect(screen.getByRole("button", { name: "Recto / verso" })).toHaveAttribute("aria-pressed", "true");
    expect(champ("fichier_recto")).not.toBeNull();
  });

  it("garde « Document » pour un document sans recto/verso", () => {
    render(
      <DocumentForm
        document={documentAvecFichiers([{ ...FICHIER_RECTO, id: "f2", role: null }])}
        categories={CATEGORIES}
      />
    );

    expect(screen.getByRole("button", { name: "Document" })).toHaveAttribute("aria-pressed", "true");
    expect(champ("fichiers")).not.toBeNull();
  });

  describe("sélection de fichiers (prise de photo page par page)", () => {
    // jsdom n'a ni DataTransfer ni URL.createObjectURL : doublures minimales.
    class FauxDataTransfer {
      files: File[] = [];
      items = { add: (f: File) => void this.files.push(f) };
    }

    beforeEach(() => {
      vi.stubGlobal("DataTransfer", FauxDataTransfer);
      URL.createObjectURL = vi.fn(() => "blob:test");
      URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => vi.unstubAllGlobals());

    const page = (nom: string) => new File(["x"], nom, { type: "image/jpeg" });
    const retraits = () => screen.queryAllByRole("button", { name: /^Retirer ce fichier de la sélection/ });
    const noms = (input: HTMLInputElement) => Array.from(input.files ?? []).map((f) => f.name);

    it("ajoute la page 2 à la page 1 au lieu de la remplacer", () => {
      render(<DocumentForm categories={CATEGORIES} />);
      const input = champ("fichiers") as HTMLInputElement;

      fireEvent.change(input, { target: { files: [page("page1.jpg")] } });
      fireEvent.change(input, { target: { files: [page("page2.jpg")] } });

      expect(retraits()).toHaveLength(2);
      // Ce qui est réellement envoyé (le FormData lit l'input) garde les deux pages, dans l'ordre.
      expect(noms(input)).toEqual(["page1.jpg", "page2.jpg"]);
    });

    it("garde la sélection quand le sélecteur de fichiers est annulé (change vide)", () => {
      render(<DocumentForm categories={CATEGORIES} />);
      const input = champ("fichiers") as HTMLInputElement;

      fireEvent.change(input, { target: { files: [page("page1.jpg")] } });
      // Chrome vide l'input quand on annule le sélecteur : l'état et l'input doivent rester alignés.
      fireEvent.change(input, { target: { files: [] } });

      expect(retraits()).toHaveLength(1);
      expect(noms(input)).toEqual(["page1.jpg"]);
    });

    it("retrouve les pages choisies après un aller-retour par « Recto / verso »", () => {
      render(<DocumentForm categories={CATEGORIES} />);
      const input = champ("fichiers") as HTMLInputElement;
      fireEvent.change(input, { target: { files: [page("page1.jpg")] } });

      fireEvent.click(screen.getByRole("button", { name: "Recto / verso" }));
      // Désactivé : pas envoyé tant que l'autre mode est affiché.
      expect(input).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Document" }));

      expect(champ("fichiers")).toBe(input);
      expect(noms(input)).toEqual(["page1.jpg"]);
      expect(retraits()).toHaveLength(1);
    });
  });
});
