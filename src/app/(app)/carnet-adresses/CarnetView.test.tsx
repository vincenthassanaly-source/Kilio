import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { creerContact, getContacts, interpreterContact } from "@/app/actions/carnet-adresses";
import { CONTACT_VIDE, type Contact } from "@/lib/carnet-adresses/contacts";
import { CarnetView } from "./CarnetView";

vi.mock("@/app/actions/carnet-adresses", () => ({
  getContacts: vi.fn(),
  creerContact: vi.fn(),
  modifierContact: vi.fn(),
  supprimerContact: vi.fn(),
  interpreterContact: vi.fn(),
}));

function contact(partiel: Partial<Contact> & { id: string; nom: string }): Contact {
  return {
    role: null,
    telephone: null,
    email: null,
    adresse: null,
    ville: null,
    note: null,
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:00Z",
    ...partiel,
  };
}

const CONTACTS: Contact[] = [
  contact({
    id: "1",
    nom: "Lucie Donati",
    role: "Dentiste",
    telephone: "06 12 34 56 78",
    adresse: "12 rue de la Paix",
    ville: "Port-de-Bouc",
  }),
  contact({ id: "2", nom: "Jean Philippe Pain", role: "Dentiste" }),
  contact({ id: "3", nom: "Jules Ferrarini", role: "Médecin du sport", email: "jules@cabinet.fr" }),
  contact({ id: "4", nom: "Paul Martin" }),
];

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CarnetView />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.mocked(getContacts).mockResolvedValue({ ok: true, data: CONTACTS });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CarnetView — liste", () => {
  it("range les contacts sous le titre de leur rôle, « Sans rôle » en dernier", async () => {
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    const titres = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titres).toEqual(["Dentiste", "Médecin du sport", "Sans rôle"]);
  });

  it("filtre par rôle avec les pastilles, puis revient à « Tous »", async () => {
    const user = userEvent.setup();
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.click(screen.getByRole("button", { name: "Médecin du sport" }));
    expect(screen.getByRole("button", { name: "Modifier Jules Ferrarini" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Modifier Lucie Donati" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tous" }));
    expect(screen.getByRole("button", { name: "Modifier Lucie Donati" })).toBeInTheDocument();
  });

  it("cherche dans la ville sans tenir compte des accents ni de la casse", async () => {
    const user = userEvent.setup();
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.type(screen.getByRole("searchbox", { name: "Chercher un contact" }), "PORT-DE");
    expect(screen.getByRole("button", { name: "Modifier Lucie Donati" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Modifier Jules Ferrarini" })).not.toBeInTheDocument();

    await user.clear(screen.getByRole("searchbox", { name: "Chercher un contact" }));
    await user.type(screen.getByRole("searchbox", { name: "Chercher un contact" }), "zzz");
    expect(screen.getByText("Aucun contact ne correspond à cette recherche.")).toBeInTheDocument();
  });

  it("propose Appeler et Itinéraire seulement quand la donnée existe", async () => {
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    expect(screen.getByRole("link", { name: "Appeler Lucie Donati" })).toHaveAttribute("href", "tel:0612345678");
    expect(screen.getByRole("link", { name: "Itinéraire vers Lucie Donati" })).toHaveAttribute(
      "href",
      expect.stringContaining("google.com/maps/search")
    );
    expect(screen.getByRole("link", { name: "Écrire à Jules Ferrarini" })).toHaveAttribute("href", "mailto:jules@cabinet.fr");
    // Jean Philippe Pain n'a ni numéro, ni e-mail, ni adresse : aucune action.
    expect(screen.queryByRole("link", { name: /Jean Philippe Pain/ })).not.toBeInTheDocument();
  });

  it("invite à ajouter un premier contact quand le carnet est vide", async () => {
    vi.mocked(getContacts).mockResolvedValue({ ok: true, data: [] });
    afficher();
    expect(await screen.findByText(/Aucun contact pour l'instant/)).toBeInTheDocument();
  });

  it("affiche l'erreur de chargement avec un bouton Réessayer", async () => {
    vi.mocked(getContacts).mockResolvedValue({ ok: false, error: "Impossible de charger le carnet d'adresses. Réessaie." });
    afficher();
    expect(await screen.findByText("Impossible de charger le carnet d'adresses. Réessaie.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });
});

describe("CarnetView — ajout", () => {
  it("refuse un contact sans nom, sans appeler le serveur", async () => {
    const user = userEvent.setup();
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.click(within(feuille).getByRole("button", { name: "Ajouter" }));

    expect(await within(feuille).findByRole("alert")).toHaveTextContent("Le nom est requis.");
    expect(creerContact).not.toHaveBeenCalled();
  });

  it("envoie la fiche saisie à la main", async () => {
    const user = userEvent.setup();
    vi.mocked(creerContact).mockResolvedValue({ ok: true, data: contact({ id: "5", nom: "Marie Durand", role: "Kiné" }) });
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.type(within(feuille).getByLabelText("Nom"), "Marie Durand");
    await user.type(within(feuille).getByLabelText("Rôle"), "Kiné");
    await user.click(within(feuille).getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(creerContact).toHaveBeenCalledWith({ ...CONTACT_VIDE, nom: "Marie Durand", role: "Kiné" }));
  });

  it("pré-remplit la fiche depuis une phrase, sans rien enregistrer", async () => {
    const user = userEvent.setup();
    vi.mocked(interpreterContact).mockResolvedValue({
      ok: true,
      data: { ...CONTACT_VIDE, nom: "Marie Durand", role: "Kinésithérapeute", telephone: "06 98 76 54 32", ville: "Martigues" },
    });
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.type(within(feuille).getByLabelText("Décris le contact en une phrase"), "kiné Marie Durand 06 98 76 54 32 Martigues");
    await user.click(within(feuille).getByRole("button", { name: "Remplir" }));

    await waitFor(() => expect(within(feuille).getByLabelText("Nom")).toHaveValue("Marie Durand"));
    expect(within(feuille).getByLabelText("Téléphone")).toHaveValue("06 98 76 54 32");
    expect(within(feuille).getByLabelText("Ville")).toHaveValue("Martigues");
    expect(within(feuille).getByRole("status")).toHaveTextContent("vérifie-la");
    expect(creerContact).not.toHaveBeenCalled();
  });

  it("affiche l'erreur de la lecture de phrase sans toucher à la fiche", async () => {
    const user = userEvent.setup();
    vi.mocked(interpreterContact).mockResolvedValue({ ok: false, error: "Je n'ai pas trouvé de nom de contact dans cette phrase." });
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.type(within(feuille).getByLabelText("Décris le contact en une phrase"), "bonjour");
    await user.click(within(feuille).getByRole("button", { name: "Remplir" }));

    expect(await within(feuille).findByRole("alert")).toHaveTextContent("Je n'ai pas trouvé de nom de contact");
    expect(within(feuille).getByLabelText("Nom")).toHaveValue("");
  });
});
