import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { creerContact, getContacts, interpreterContact, modifierContact } from "@/app/actions/carnet-adresses";
import { CONTACT_VIDE, type Contact } from "@/lib/carnet-adresses/contacts";
import { getToasts } from "@/components/toast/toast-store";
import { queryKeys } from "@/lib/query/keys";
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
  const vue = render(
    <QueryClientProvider client={client}>
      <CarnetView />
    </QueryClientProvider>
  );
  return { ...vue, client };
}

/** Promesse résolue à la main, pour agir pendant un appel serveur. */
function enAttente<T>() {
  let resoudre!: (valeur: T) => void;
  const promesse = new Promise<T>((r) => (resoudre = r));
  return { promesse, resoudre };
}

beforeEach(() => {
  vi.mocked(getContacts).mockResolvedValue({ ok: true, data: CONTACTS });
});

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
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

describe("CarnetView — réseau", () => {
  it("garde la liste affichée quand une relecture échoue", async () => {
    const { client } = afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });

    vi.mocked(getContacts).mockResolvedValue({ ok: false, error: "Impossible de charger le carnet d'adresses. Réessaie." });
    await client.invalidateQueries({ queryKey: queryKeys.contacts });

    expect(await screen.findByText(/Actualisation impossible/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Appeler Lucie Donati" })).toBeInTheDocument();
  });

  it("remplace le message technique d'une coupure réseau", async () => {
    vi.mocked(getContacts).mockRejectedValue(new TypeError("Failed to fetch"));
    afficher();
    expect(await screen.findByText(/Pas de connexion : impossible de charger/)).toBeInTheDocument();
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
  });

  it("explique l'attente hors ligne, puis charge au retour du réseau", async () => {
    onlineManager.setOnline(false);
    afficher();
    expect(await screen.findByText(/dès le retour du réseau/)).toBeInTheDocument();

    onlineManager.setOnline(true);
    expect(await screen.findByRole("button", { name: "Modifier Lucie Donati" })).toBeInTheDocument();
  });

  it("ne présente pas un contact ajouté comme tout le carnet quand la liste n'a pas pu être lue", async () => {
    const user = userEvent.setup();
    vi.mocked(getContacts).mockResolvedValueOnce({ ok: false, error: "Impossible de charger le carnet d'adresses. Réessaie." });
    const nouveau = contact({ id: "5", nom: "Marie Durand" });
    vi.mocked(creerContact).mockResolvedValue({ ok: true, data: nouveau });
    afficher();
    await screen.findByRole("button", { name: "Réessayer" });

    vi.mocked(getContacts).mockResolvedValue({ ok: true, data: [...CONTACTS, nouveau] });
    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.type(within(feuille).getByLabelText("Nom"), "Marie Durand");
    await user.click(within(feuille).getByRole("button", { name: "Ajouter" }));

    expect(await screen.findByRole("button", { name: "Modifier Marie Durand" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Modifier Lucie Donati" })).toBeInTheDocument();
  });
});

describe("CarnetView — enchaînements", () => {
  it("lève le filtre qui cacherait le contact ajouté", async () => {
    const user = userEvent.setup();
    vi.mocked(creerContact).mockResolvedValue({ ok: true, data: contact({ id: "5", nom: "Marie Durand", role: "Kiné" }) });
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });
    await user.click(screen.getByRole("button", { name: "Dentiste" }));

    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    await user.type(within(feuille).getByLabelText("Nom"), "Marie Durand");
    await user.click(within(feuille).getByRole("button", { name: "Ajouter" }));

    expect(await screen.findByRole("button", { name: "Modifier Marie Durand" })).toBeInTheDocument();
  });

  it("ne referme pas une autre fiche quand un envoi se termine après la fermeture de la sienne", async () => {
    const user = userEvent.setup();
    const envoi = enAttente<Awaited<ReturnType<typeof modifierContact>>>();
    vi.mocked(modifierContact).mockReturnValue(envoi.promesse);
    afficher();
    await user.click(await screen.findByRole("button", { name: "Modifier Lucie Donati" }));
    let feuille = await screen.findByRole("dialog");
    await user.click(within(feuille).getByRole("button", { name: "Enregistrer" }));
    await user.click(within(feuille).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Modifier Paul Martin" }));
    feuille = await screen.findByRole("dialog");
    envoi.resoudre({ ok: true, data: { ...CONTACTS[0], nom: "Lucie Donati-Roux" } });

    expect(await screen.findByText("Lucie Donati-Roux")).toBeInTheDocument();
    // Laisse à une fermeture fautive le temps de finir son animation de sortie.
    await new Promise((r) => setTimeout(r, 800));
    expect(within(screen.getByRole("dialog")).getByLabelText("Nom")).toHaveValue("Paul Martin");
  });

  it("signale par un toast l'échec d'un envoi dont la feuille est fermée", async () => {
    const user = userEvent.setup();
    const envoi = enAttente<Awaited<ReturnType<typeof modifierContact>>>();
    vi.mocked(modifierContact).mockReturnValue(envoi.promesse);
    afficher();
    await user.click(await screen.findByRole("button", { name: "Modifier Lucie Donati" }));
    const feuille = await screen.findByRole("dialog");
    await user.click(within(feuille).getByRole("button", { name: "Enregistrer" }));
    await user.click(within(feuille).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    envoi.resoudre({ ok: false, error: "Échec de test" });
    await waitFor(() => expect(getToasts()).toContainEqual(expect.objectContaining({ text: "Échec de test", tone: "error" })));
  });

  it("garde ce qui a été tapé à la main, mais pas les restes d'une phrase précédente", async () => {
    const user = userEvent.setup();
    vi.mocked(interpreterContact)
      .mockResolvedValueOnce({ ok: true, data: { ...CONTACT_VIDE, nom: "Marie Durand", telephone: "06 98 76 54 32" } })
      .mockResolvedValueOnce({ ok: true, data: { ...CONTACT_VIDE, nom: "Paul Plombier" } });
    afficher();
    await screen.findByRole("button", { name: "Modifier Lucie Donati" });
    await user.click(screen.getByRole("button", { name: /Ajouter un contact/ }));
    const feuille = await screen.findByRole("dialog", { name: "Nouveau contact" });
    const phrase = within(feuille).getByLabelText("Décris le contact en une phrase");

    await user.type(within(feuille).getByLabelText("Note"), "Ferme le jeudi");
    await user.type(phrase, "Marie{Enter}");
    await waitFor(() => expect(within(feuille).getByLabelText("Téléphone")).toHaveValue("06 98 76 54 32"));
    expect(within(feuille).getByLabelText("Note")).toHaveValue("Ferme le jeudi");

    await user.type(phrase, " Paul{Enter}");
    await waitFor(() => expect(within(feuille).getByLabelText("Nom")).toHaveValue("Paul Plombier"));
    expect(within(feuille).getByLabelText("Téléphone")).toHaveValue("");
    expect(within(feuille).getByLabelText("Note")).toHaveValue("Ferme le jeudi");
  });
});
