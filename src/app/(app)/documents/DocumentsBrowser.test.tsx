import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// `useSearchParams` vaut null hors de l'app router : les tests existants passent par
// les props et l'état local. Les tests « adresse » y mettent de vraies URLSearchParams.
const adresse = vi.hoisted(() => ({ params: null as URLSearchParams | null }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => adresse.params,
}));

// Les composants lourds (formulaire, cartes, modal de tri) sont remplacés : on teste
// ici le filtrage par catégorie et le tri de la page Documents, pas leur rendu.
vi.mock("@/app/actions/documents-recherche", () => ({ rechercherDocuments: vi.fn() }));
vi.mock("./AddDocumentToggle", () => ({ AddDocumentToggle: () => null }));
vi.mock("./TriVracModal", () => ({ TriVracModal: () => null }));
vi.mock("./ReorganiserModal", () => ({
  ReorganiserModal: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="Réorganiser les documents">
      <button type="button" onClick={onClose}>
        Fermer la fenêtre
      </button>
    </div>
  ),
}));
// `montages` compte les fois où la liste est (re)construite : un changement de clé la remonte.
const liste = vi.hoisted(() => ({ montages: 0 }));
vi.mock("./DocumentsList", async () => {
  const { useEffect } = await import("react");
  return {
    DocumentsList: ({ documents }: { documents: { id: string; nom: string }[] }) => {
      useEffect(() => {
        liste.montages += 1;
      }, []);
      return (
        <ul data-testid="liste">
          {documents.map((d) => (
            <li key={d.id}>{d.nom}</li>
          ))}
        </ul>
      );
    },
  };
});

import { rechercherDocuments } from "@/app/actions/documents-recherche";
import { DocumentsBrowser } from "./DocumentsBrowser";
import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";
import { act } from "@testing-library/react";

const CATEGORIES = ["Identité", "Logement", "Santé", "Travail"];

function document(id: string, nom: string, categorie: string | null, extra: Record<string, unknown> = {}) {
  return {
    id,
    nom,
    categorie,
    notes: null,
    en_vrac: false,
    created_at: `2026-10-${id.padStart(2, "0")}T10:00:00Z`,
    updated_at: "2026-10-29T10:00:00Z",
    fichiers: [],
    ...extra,
  } as never;
}

const DOCUMENTS = [
  document("1", "Carte d'identité", "Identité"),
  document("2", "Facture EDF", "Logement"),
  document("3", "Bail", "Logement"),
  document("4", "Sans catégorie", null),
  document("5", "Reçu au vrac", "Santé", { en_vrac: true }),
];

function noms() {
  return within(screen.getByTestId("liste"))
    .getAllByRole("listitem")
    .map((li) => li.textContent);
}

afterEach(() => {
  cleanup();
  adresse.params = null;
  liste.montages = 0;
  vi.restoreAllMocks();
});

describe("DocumentsBrowser : catégories", () => {
  it("propose une pastille par catégorie qui a des documents classés, avec leur nombre", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    const groupe = screen.getByRole("group", { name: "Filtrer par catégorie" });
    expect(within(groupe).getByRole("button", { name: /Identité/ })).toHaveTextContent("Identité 1");
    expect(within(groupe).getByRole("button", { name: /Logement/ })).toHaveTextContent("Logement 2");
    // Ni une catégorie vide (« Travail »), ni celle d'un document encore en vrac (« Santé »).
    expect(within(groupe).queryByRole("button", { name: /Travail/ })).toBeNull();
    expect(within(groupe).queryByRole("button", { name: /Santé/ })).toBeNull();
  });

  it("n'affiche plus d'étiquettes ni de tri par échéance", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(screen.queryByText(/étiquette/i)).toBeNull();
    // Tri compact : libellés courts visibles, noms complets annoncés.
    const tri = screen.getByRole("group", { name: "Ordre des documents" });
    expect(within(tri).getAllByRole("button").map((o) => o.textContent)).toEqual(["Récent", "A→Z", "Catégorie"]);
    expect(within(tri).getAllByRole("button").map((o) => o.getAttribute("aria-label"))).toEqual([
      "Récent",
      "Nom A→Z",
      "Catégorie A→Z",
    ]);
    expect(within(tri).getByRole("button", { name: "Récent" })).toHaveAttribute("aria-pressed", "true");
  });

  it("filtre la liste au toucher d'une pastille, avec coche et état pressé, et se retire au second toucher", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(noms().sort()).toEqual(["Bail", "Carte d'identité", "Facture EDF", "Sans catégorie"]);

    const logement = screen.getByRole("button", { name: /Logement/ });
    expect(logement).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(logement);
    expect(noms().sort()).toEqual(["Bail", "Facture EDF"]);
    expect(logement).toHaveAttribute("aria-pressed", "true");
    // L'état ne tient pas qu'à la couleur : une coche (tracée) s'ajoute.
    expect(logement.querySelector("svg")).not.toBeNull();

    fireEvent.click(logement);
    expect(noms()).toHaveLength(4);
    expect(logement).toHaveAttribute("aria-pressed", "false");
  });

  it("cumule plusieurs catégories", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    fireEvent.click(screen.getByRole("button", { name: /Logement/ }));
    fireEvent.click(screen.getByRole("button", { name: /Identité/ }));

    expect(noms().sort()).toEqual(["Bail", "Carte d'identité", "Facture EDF"]);
  });

  it("présélectionne la catégorie ouverte depuis l'écran Catégories (?categorie=)", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} categoriesInitiales={["Logement"]} />);

    expect(noms().sort()).toEqual(["Bail", "Facture EDF"]);
    expect(screen.getByRole("button", { name: /Logement/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("garde visible une catégorie présélectionnée sans document, avec un message clair", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} categoriesInitiales={["Travail"]} />);

    expect(screen.getByRole("button", { name: /Travail/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Aucun document dans cette catégorie.")).toBeInTheDocument();
  });

  it("fait passer les pastilles à la ligne au lieu de les couper dans une rangée qui défile", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    const classes = screen.getByRole("group", { name: "Filtrer par catégorie" }).className;
    expect(classes).toContain("flex-wrap");
    expect(classes).not.toContain("overflow-x-auto");
  });

  it("garde le lien vers la gestion des catégories", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(screen.getByRole("link", { name: "Gérer les catégories" })).toHaveAttribute("href", "/documents/categories");
  });

  it("trie par catégorie A→Z, les documents sans catégorie en dernier", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    fireEvent.click(screen.getByRole("button", { name: "Catégorie A→Z" }));

    expect(noms()).toEqual(["Carte d'identité", "Bail", "Facture EDF", "Sans catégorie"]);
  });

  it("les documents en vrac n'apparaissent pas dans la liste principale", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(noms()).not.toContain("Reçu au vrac");
    expect(screen.getByRole("button", { name: "Vrac, 1 à trier" })).toBeInTheDocument();
  });
});

describe("DocumentsBrowser : suppression en attente d'annulation", () => {
  it("cache un document dont la suppression est en cours, et le réaffiche si on annule", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(noms()).toContain("Facture EDF");

    act(() => masquerElement("document", "2"));
    expect(noms()).not.toContain("Facture EDF");
    expect(noms()).toContain("Bail");

    act(() => reafficherElement("document", "2"));
    expect(noms()).toContain("Facture EDF");
  });
});

describe("DocumentsBrowser : réorganiser", () => {
  it("ouvre la fenêtre de réorganisation et la referme", async () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(screen.queryByRole("dialog")).toBeNull();
    // « Réorganiser » est rangé dans le menu « … » de l'en-tête.
    fireEvent.click(screen.getByRole("button", { name: "Plus d'actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Réorganiser" }));
    // Chargée à la demande (next/dynamic) : elle apparaît un instant après le toucher.
    expect(await screen.findByRole("dialog", { name: "Réorganiser les documents" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fermer la fenêtre" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("reste disponible depuis l'onglet Vrac", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} vracInitial />);

    fireEvent.click(screen.getByRole("button", { name: "Plus d'actions" }));
    expect(screen.getByRole("menuitem", { name: "Réorganiser" })).toBeInTheDocument();
  });

  it("n'apparaît pas tant qu'il y a moins de deux documents classés", () => {
    render(
      <DocumentsBrowser
        documents={[document("1", "Carte d'identité", "Identité"), document("5", "Reçu au vrac", null, { en_vrac: true })]}
        categories={CATEGORIES}
      />
    );

    // Seule action du menu : sans elle, pas de bouton « … » du tout.
    expect(screen.queryByRole("button", { name: "Plus d'actions" })).toBeNull();
  });
});

describe("DocumentsBrowser : l'adresse fait foi", () => {
  it("applique le filtre de `?categorie=` même si l'écran était déjà affiché sans filtre", () => {
    adresse.params = new URLSearchParams();
    const { rerender } = render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(noms()).toEqual(expect.arrayContaining(["Carte d'identité", "Facture EDF", "Bail"]));

    // Même écran conservé par Next : seul le lien depuis Catégories change l'adresse.
    adresse.params = new URLSearchParams("categorie=Logement");
    rerender(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(noms()).toEqual(expect.arrayContaining(["Facture EDF", "Bail"]));
    expect(noms()).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Logement/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("passe d'une catégorie à une autre quand l'adresse change", () => {
    adresse.params = new URLSearchParams("categorie=Logement");
    const { rerender } = render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(noms()).toHaveLength(2);

    adresse.params = new URLSearchParams("categorie=Identité");
    rerender(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(noms()).toEqual(["Carte d'identité"]);
  });

  it("retire le filtre quand l'adresse n'a plus de `?categorie=`", () => {
    adresse.params = new URLSearchParams("categorie=Logement");
    const { rerender } = render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    adresse.params = new URLSearchParams();
    rerender(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(noms()).toHaveLength(4);
  });

  it("met l'adresse à jour au toucher d'une pastille, sans ajouter de pas d'historique", () => {
    adresse.params = new URLSearchParams("vrac=0");
    window.history.replaceState(null, "", "/documents?vrac=0");
    const remplace = vi.spyOn(window.history, "replaceState");
    const empile = vi.spyOn(window.history, "pushState");
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    fireEvent.click(screen.getByRole("button", { name: /Logement/ }));

    expect(remplace).toHaveBeenCalledTimes(1);
    expect(remplace.mock.calls[0][2]).toContain("categorie=Logement");
    expect(remplace.mock.calls[0][2]).toContain("vrac=0");
    expect(empile).not.toHaveBeenCalled();
  });

  it("ouvre l'onglet Vrac quand `?vrac=1` arrive sur un écran déjà affiché", () => {
    adresse.params = new URLSearchParams();
    const { rerender } = render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(screen.queryByText(/Documents reçus par le partage/)).toBeNull();

    adresse.params = new URLSearchParams("vrac=1");
    rerender(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(screen.getByText(/Documents reçus par le partage/)).toBeInTheDocument();
  });

  it("reconstruit la liste quand le filtre de l'adresse change, pour qu'aucune carte filtrée ne reste affichée", () => {
    adresse.params = new URLSearchParams();
    const { rerender } = render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(liste.montages).toBe(1);

    adresse.params = new URLSearchParams("categorie=Identité");
    rerender(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);

    expect(liste.montages).toBe(2);
    expect(noms()).toEqual(["Carte d'identité"]);
  });

  it("reconstruit la liste à chaque recherche, mais pas quand on change seulement le tri", () => {
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(liste.montages).toBe(1);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "bail" } });
    expect(liste.montages).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Nom A→Z" }));
    expect(liste.montages).toBe(2);
  });

  it("laisse basculer à la main entre Documents et Vrac sans que l'adresse ne le reprenne", () => {
    adresse.params = new URLSearchParams("vrac=1");
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    expect(screen.getByText(/Documents reçus par le partage/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Documents" }));

    expect(screen.queryByText(/Documents reçus par le partage/)).toBeNull();
  });
});

describe("DocumentsBrowser : recherche par l'IA", () => {
  const champ = () => screen.getByRole("searchbox");
  const chercher = (question: string) => {
    fireEvent.change(champ(), { target: { value: question } });
    fireEvent.click(screen.getByRole("button", { name: "Chercher avec l’IA" }));
  };

  it("ignore une réponse arrivée après que la question a changé", async () => {
    let repondre: (v: unknown) => void = () => {};
    vi.mocked(rechercherDocuments).mockReturnValueOnce(new Promise((ok) => (repondre = ok)) as never);
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    chercher("électricité");
    fireEvent.change(champ(), { target: { value: "bail" } });

    await act(async () => repondre({ ok: true, data: { ids: ["2"], nonLus: 0, tronque: false } }));

    expect(screen.queryByText("Sélection de l’IA")).toBeNull();
    expect(noms()).toEqual(["Bail"]);
    // Une nouvelle recherche est possible tout de suite.
    expect(screen.getByRole("button", { name: "Chercher avec l’IA" })).toBeEnabled();
  });

  it("dit quand seuls les documents récents ont été cherchés, et rend le focus au champ en effaçant", async () => {
    vi.mocked(rechercherDocuments).mockResolvedValueOnce({ ok: true, data: { ids: ["2"], nonLus: 0, tronque: true } });
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    chercher("électricité");

    expect(await screen.findByText(/documents les plus récents ont été cherchés/)).toBeInTheDocument();
    expect(noms()).toEqual(["Facture EDF"]);
    fireEvent.click(screen.getByRole("button", { name: "Effacer" }));
    expect(champ()).toHaveFocus();
  });

  it("sans réseau, ne parle pas d'enregistrement", async () => {
    vi.mocked(rechercherDocuments).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<DocumentsBrowser documents={DOCUMENTS} categories={CATEGORIES} />);
    chercher("électricité");
    expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion. Réessaie une fois en ligne.");
  });
});
