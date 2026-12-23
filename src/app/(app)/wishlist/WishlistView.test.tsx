import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { creerEnvie, getEnvies, modifierEnvie, supprimerEnvie } from "@/app/actions/wishlist";
import { showErrorToast } from "@/components/toast/toast-store";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { queryKeys } from "@/lib/query/keys";
import type { Envie } from "@/lib/wishlist/envies";
import { WishlistView } from "./WishlistView";

vi.mock("@/app/actions/wishlist", () => ({ getEnvies: vi.fn(), creerEnvie: vi.fn(), modifierEnvie: vi.fn(), supprimerEnvie: vi.fn() }));
vi.mock("@/lib/actions/suppressionDifferee", () => ({ supprimerAvecAnnulation: vi.fn() }));
vi.mock("@/components/toast/toast-store", async (original) => ({
  ...(await original<typeof import("@/components/toast/toast-store")>()),
  showErrorToast: vi.fn(),
}));

function envie(id: string, partiel: Partial<Envie> = {}): Envie {
  return {
    id,
    nom: id,
    prix_estime: null,
    image_url: null,
    etiquettes: [],
    pour: null,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
    ...partiel,
  };
}

const VASE = envie("Vase", { etiquettes: ["Maison"] });
const LIVRE = envie("Livre", { etiquettes: ["Cadeaux"], pour: "Zoé" });

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <WishlistView />
    </QueryClientProvider>
  );
  return client;
}

const ligne = (nom: string) => screen.findByRole("button", { name: new RegExp(`^${nom}.*modifier$`) });
const ligneAbsente = (nom: string) => screen.queryByRole("button", { name: new RegExp(`^${nom}.*modifier$`) });
const ouvrirCreation = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: /Ajouter un article/ }));
  return screen.getByRole("dialog", { name: "Nouvel article" });
};
const ajouter = (feuille: HTMLElement) => within(feuille).getByRole("button", { name: "Ajouter" });

/** Réponse d'action que le test libère quand il veut. */
function enSuspens<T>() {
  let repondre!: (valeur: T) => void;
  const promesse = new Promise<T>((r) => (repondre = r));
  return { promesse, repondre };
}

beforeEach(() => {
  vi.mocked(getEnvies).mockResolvedValue({ ok: true, data: [VASE, LIVRE] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.clearAllMocks();
});

describe("chargement", () => {
  it("hors ligne sans données : un message, puis la liste au retour du réseau", async () => {
    onlineManager.setOnline(false);
    afficher();
    expect(await screen.findByText(/Pas de connexion/)).toBeInTheDocument();
    act(() => onlineManager.setOnline(true));
    expect(await ligne("Vase")).toBeInTheDocument();
  });

  it("ne montre jamais le message technique d'un appel qui n'aboutit pas", async () => {
    vi.mocked(getEnvies).mockRejectedValue(new TypeError("Failed to fetch"));
    afficher();
    expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion");
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
  });

  it("garde les articles à l'écran quand une relecture échoue", async () => {
    const client = afficher();
    await ligne("Vase");
    vi.mocked(getEnvies).mockResolvedValue({ ok: false, error: "panne" });
    await act(() => client.invalidateQueries({ queryKey: queryKeys.wishlist }));
    expect(await screen.findByText(/peut-être pas à jour/)).toBeInTheDocument();
    expect(await ligne("Vase")).toBeInTheDocument();
  });
});

describe("création", () => {
  it("enregistre l'étiquette tapée mais pas encore ajoutée, avec sa graphie connue", async () => {
    const user = userEvent.setup();
    vi.mocked(creerEnvie).mockResolvedValue({ ok: true, data: envie("Tapis", { etiquettes: ["Maison"] }) });
    afficher();
    await ligne("Vase");
    const feuille = await ouvrirCreation(user);
    await user.type(within(feuille).getByLabelText("Nom"), "Tapis");
    await user.type(within(feuille).getByRole("textbox", { name: "Nouvelle étiquette" }), "maison");
    await user.click(ajouter(feuille));
    await waitFor(() => expect(creerEnvie).toHaveBeenCalledOnce());
    expect(vi.mocked(creerEnvie).mock.calls[0][0].getAll("etiquette")).toEqual(["Maison"]);
  });

  it("retire le filtre qui cacherait le nouvel article", async () => {
    const user = userEvent.setup();
    const tapis = envie("Tapis");
    vi.mocked(creerEnvie).mockImplementation(async () => {
      vi.mocked(getEnvies).mockResolvedValue({ ok: true, data: [tapis, VASE, LIVRE] });
      return { ok: true, data: tapis };
    });
    afficher();
    await ligne("Vase");
    await user.click(screen.getByRole("button", { name: "Maison" }));
    expect(ligneAbsente("Livre")).toBeNull();
    const feuille = await ouvrirCreation(user);
    await user.type(within(feuille).getByLabelText("Nom"), "Tapis{Enter}");
    expect(await ligne("Tapis")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tous" })).toHaveAttribute("aria-pressed", "true");
  });

  it("un article ajouté avant la fin du premier chargement ne cache pas les autres", async () => {
    const user = userEvent.setup();
    const lecture = enSuspens<Awaited<ReturnType<typeof getEnvies>>>();
    vi.mocked(getEnvies).mockReturnValueOnce(lecture.promesse);
    const tapis = envie("Tapis");
    vi.mocked(creerEnvie).mockResolvedValue({ ok: true, data: tapis });
    vi.mocked(getEnvies).mockResolvedValue({ ok: true, data: [tapis, VASE, LIVRE] });
    afficher();
    const feuille = await ouvrirCreation(user);
    await user.type(within(feuille).getByLabelText("Nom"), "Tapis{Enter}");
    expect(await ligne("Tapis")).toBeInTheDocument();
    expect(await ligne("Vase")).toBeInTheDocument();
    // La première lecture, partie avant l'ajout, arrive en dernier : elle est ignorée.
    await act(async () => lecture.repondre({ ok: true, data: [VASE, LIVRE] }));
    expect(await ligne("Tapis")).toBeInTheDocument();
  });

  it("un double envoi pendant la fermeture ne crée qu'un article", async () => {
    const user = userEvent.setup();
    vi.mocked(creerEnvie).mockResolvedValue({ ok: true, data: envie("Tapis") });
    afficher();
    await ligne("Vase");
    const feuille = await ouvrirCreation(user);
    await user.type(within(feuille).getByLabelText("Nom"), "Tapis");
    const formulaire = feuille.querySelector("form")!;
    fireEvent.submit(formulaire);
    await waitFor(() => expect(creerEnvie).toHaveBeenCalledOnce());
    await act(async () => {});
    fireEvent.submit(formulaire);
    await act(async () => {});
    expect(creerEnvie).toHaveBeenCalledOnce();
  });
});

describe("feuille fermée pendant l'envoi", () => {
  it("signale l'échec par un toast et ne referme pas la feuille ouverte ensuite", async () => {
    const user = userEvent.setup();
    const envoi = enSuspens<Awaited<ReturnType<typeof modifierEnvie>>>();
    vi.mocked(modifierEnvie).mockReturnValue(envoi.promesse);
    afficher();
    await user.click(await ligne("Vase"));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    // Rouvrir tout de suite, pendant l'animation de fermeture : l'autre article, avec ses champs à lui.
    fireEvent.click((await ligne("Livre"))!);
    await waitFor(() => expect(screen.getByLabelText("Nom")).toHaveValue("Livre"));

    await act(async () => envoi.repondre({ ok: false, error: "L'article n'a pas pu être enregistré. Réessaie." }));
    expect(showErrorToast).toHaveBeenCalledWith("L'article n'a pas pu être enregistré. Réessaie.");
    expect(screen.getByLabelText("Nom")).toHaveValue("Livre");
  });

  it("un envoi réussi en retard laisse ouverte la feuille suivante", async () => {
    const user = userEvent.setup();
    const envoi = enSuspens<Awaited<ReturnType<typeof modifierEnvie>>>();
    vi.mocked(modifierEnvie).mockReturnValue(envoi.promesse);
    afficher();
    await user.click(await ligne("Vase"));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await user.click(screen.getByRole("button", { name: "Fermer" }));
    fireEvent.click((await ligne("Livre"))!);
    await act(async () => envoi.repondre({ ok: true, data: VASE }));
    await act(() => new Promise((r) => setTimeout(r, 600)));
    expect(screen.getByLabelText("Nom")).toHaveValue("Livre");
  });
});

it("un double tap sur « Supprimer » ne lance qu'une suppression annulable", async () => {
  const user = userEvent.setup();
  afficher();
  await user.click(await ligne("Vase"));
  const bouton = screen.getByRole("button", { name: "Supprimer" });
  fireEvent.click(bouton);
  fireEvent.click(bouton);
  expect(supprimerAvecAnnulation).toHaveBeenCalledOnce();
  expect(supprimerEnvie).not.toHaveBeenCalled();
});

it("une photo qui ne charge pas laisse place au pictogramme", async () => {
  vi.mocked(getEnvies).mockResolvedValue({
    ok: true,
    data: [envie("Vase", { image_url: "https://vsmtkopkqasrdnjceegp.supabase.co/storage/v1/object/public/wishlist-images/a.jpg" })],
  });
  afficher();
  const bouton = await ligne("Vase");
  fireEvent.error(bouton.querySelector("img")!);
  expect(bouton.querySelector("img")).toBeNull();
  expect(bouton.querySelector("svg")).not.toBeNull();
});
