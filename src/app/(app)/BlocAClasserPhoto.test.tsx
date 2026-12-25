import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { elementManuel, type ElementSaisie } from "@/lib/saisie/compute";
import type { Capture } from "@/lib/captures/compute";

const base = vi.hoisted(() => ({ photos: [] as { id: string }[] }));
vi.mock("@/lib/offline/db", () => ({
  db: {
    pending_actions: { toArray: async () => [], add: vi.fn(), bulkDelete: vi.fn() },
    captures_photos: {
      toArray: async () => [...base.photos],
      put: async (l: { id: string }) => void base.photos.push(l),
      delete: async (id: string) => void (base.photos = base.photos.filter((l) => l.id !== id)),
    },
    transaction: async (_m: string, _t: unknown, fn: () => Promise<void>) => fn(),
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/actions/recherche", () => ({ rechercheGlobale: vi.fn(async () => []) }));
vi.mock("@/app/actions/captures", () => ({
  getCaptures: vi.fn(),
  creerCapture: vi.fn(),
  classerCapture: vi.fn(),
  annulerClassement: vi.fn(),
  supprimerCapture: vi.fn(),
  garderPhoto: vi.fn(),
  annulerPhotoGardee: vi.fn(),
}));
vi.mock("@/app/actions/collections", () => ({ getCollectionsAvecApercu: vi.fn(async () => [{ id: "col-1", nom: "Vacances" }]) }));
vi.mock("@/app/actions/taches", () => ({ getListes: vi.fn(async () => []), setTacheFait: vi.fn(), deleteTache: vi.fn() }));
vi.mock("@/app/actions/films", () => ({ chercherFilms: vi.fn() }));
vi.mock("@/app/actions/wishlist", () => ({ getEnvies: vi.fn(async () => ({ ok: true, data: [] })) }));
vi.mock("@/app/actions/carnet-adresses", () => ({ getContacts: vi.fn(async () => ({ ok: true, data: [] })) }));
vi.mock("@/components/toast/toast-store", () => ({ showToast: vi.fn(), showErrorToast: vi.fn(), showActionToast: vi.fn(() => 1), dismissToast: vi.fn() }));

import { annulerPhotoGardee, garderPhoto, getCaptures, supprimerCapture } from "@/app/actions/captures";
import { showActionToast } from "@/components/toast/toast-store";
import { oublierPhotoLocale } from "@/lib/captures/photosLocales";
import { ChampAccueil } from "./ChampAccueil";

const ID = "00000000-0000-4000-8000-000000000001";
const P = "00000000-0000-4000-8000-000000000002";
const evenement: ElementSaisie = { ...elementManuel("x"), type: "evenement", titre: "Concert de Noël", notes: "Salle Pleyel", date: "2026-12-27", heure: "20:00" };

const photo = (patch: Partial<Capture> = {}): Capture => ({
  id: ID,
  texte: "Affiche du concert",
  creeLe: "2026-12-25T10:00:00Z",
  etat: "analysee",
  propositions: [{ id: P, element: evenement, classement: null }],
  classee: false,
  photo: { url: "https://s.test/a.jpg?token=1", gardee: null },
  ...patch,
});

let client: QueryClient;
function rendre(captures: Capture[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(queryKeys.captures, captures);
  vi.mocked(getCaptures).mockImplementation(async () => client.getQueryData<Capture[]>(queryKeys.captures) ?? []);
  render(
    <QueryClientProvider client={client}>
      <ChampAccueil />
    </QueryClientProvider>
  );
  return userEvent.setup();
}
const bouton = (name: string | RegExp) => screen.getByRole("button", { name });
const titre = () => screen.queryByRole("heading", { name: /À classer/ });

beforeEach(() => {
  vi.clearAllMocks();
  base.photos = [];
  Object.assign(URL, { createObjectURL: () => "blob:photo", revokeObjectURL: () => {} });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ code: "debit" })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("bouton photo", () => {
  it("propose l'appareil photo ou la galerie, et s'efface dès qu'on tape", async () => {
    const user = rendre([]);
    await user.click(bouton("Ajouter une photo"));
    expect(screen.getByLabelText("Prendre une photo")).toHaveAttribute("capture", "environment");
    expect(screen.getByLabelText("Galerie")).not.toHaveAttribute("capture");
    await user.type(screen.getByPlaceholderText(/Ajoute…/), "lait");
    expect(screen.queryByRole("button", { name: "Ajouter une photo" })).toBeNull();
    expect(screen.queryByLabelText("Galerie")).toBeNull();
  });

  it("la photo s'affiche aussitôt dans « À classer », gardée sur le téléphone", async () => {
    const user = rendre([]);
    await user.click(bouton("Ajouter une photo"));
    fireEvent.change(screen.getByLabelText("Galerie"), { target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] } });
    expect(await screen.findByText(/Gardée sur ce téléphone/)).toBeInTheDocument();
    expect(titre()).toHaveTextContent("À classer (1)");
    expect(base.photos).toHaveLength(1);
    await act(() => oublierPhotoLocale(base.photos[0].id));
    expect(titre()).toBeNull();
  });

  it("photo illisible : message, rien n'est ajouté", async () => {
    const user = rendre([]);
    await user.click(bouton("Ajouter une photo"));
    fireEvent.change(screen.getByLabelText("Galerie"), { target: { files: [new File([], "a.jpg", { type: "image/jpeg" })] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/illisible/);
    expect(titre()).toBeNull();
  });
});

describe("carte d'une photo", () => {
  it("vignette, légende et suggestion ; un tap agrandit la photo", async () => {
    const user = rendre([photo()]);
    expect(screen.getByText("Affiche du concert")).toBeInTheDocument();
    expect(bouton("Valider « Concert de Noël »")).toBeInTheDocument();
    await user.click(bouton("Agrandir la photo « Affiche du concert »"));
    expect(screen.getByRole("dialog", { name: "Photo agrandie" })).toBeInTheDocument();
  });

  it("nouvelle URL signée : l'image ne change que si l'ancienne ne marche plus", async () => {
    rendre([photo()]);
    const image = () => bouton(/^Agrandir/).querySelector("img");
    await act(async () => {
      client.setQueryData(queryKeys.captures, [photo({ texte: "Relue", photo: { url: "https://s.test/a.jpg?token=2", gardee: null } })]);
    });
    await screen.findByText("Relue");
    expect(image()).toHaveAttribute("src", "https://s.test/a.jpg?token=1");
    fireEvent.error(image()!);
    expect(image()).toHaveAttribute("src", "https://s.test/a.jpg?token=2");
  });

  it.each<[string, Partial<Capture>, RegExp, boolean]>([
    ["rien trouvé", { etat: "analysee" }, /Pas de suggestion pour cette photo/, false],
    ["quota", { etat: "quota" }, /quota gratuit/, true],
    ["Gemini muet", { etat: "echec" }, /n'a pas répondu/, true],
  ])("sans suggestion (%s) : se classe à la main ou se garde", async (_nom, patch, message, relance) => {
    const user = rendre([photo({ propositions: [], texte: "Photo", ...patch })]);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(!!screen.queryByRole("button", { name: "Demander une suggestion" })).toBe(relance);
    expect(bouton("Garder la photo « Photo »")).toBeInTheDocument();
    await user.click(bouton("Classer « Photo »"));
    const feuille = await screen.findByRole("dialog", { name: "Classer" });
    expect(await within(feuille).findByLabelText("Titre")).toHaveValue("");
    expect(within(feuille).getByRole("button", { name: /^Agrandir la photo/ })).toBeInTheDocument();
  });

  it("écarter la suggestion ne supprime que la suggestion", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(supprimerCapture).mockResolvedValue({ ok: true, data: photo({ propositions: [] }) });
    rendre([photo()]);
    fireEvent.click(bouton("Supprimer « Concert de Noël »"));
    // Le temps de l'annulation : la photo reste, sans rien proposer.
    expect(titre()).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Classer/ })).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(supprimerCapture).toHaveBeenCalledWith(ID, P);
    vi.useRealTimers();
    expect(await screen.findByRole("button", { name: "Classer « Affiche du concert »" })).toBeInTheDocument();
  });
});

describe("« Garder la photo »", () => {
  it("dans une collection : dit où, et « Annuler » revient en arrière", async () => {
    const gardee = { module: "collection" as const, id: ID, collectionId: "col-1", nom: "Vacances" };
    vi.mocked(garderPhoto).mockResolvedValue({ ok: true, data: { gardee, capture: photo({ photo: { url: null, gardee } }) } });
    vi.mocked(annulerPhotoGardee).mockResolvedValue({ ok: true, data: photo() });
    const user = rendre([photo()]);
    await user.click(bouton(/^Garder la photo/));
    const feuille = await screen.findByRole("dialog", { name: "Garder la photo" });
    expect(await within(feuille).findByRole("button", { name: "Documents, à trier" })).toBeInTheDocument();
    await user.click(await within(feuille).findByRole("button", { name: "Vacances" }));
    expect(garderPhoto).toHaveBeenCalledWith(ID, "col-1");
    expect(await screen.findByText("Gardée dans « Vacances »")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => vi.mocked(showActionToast).mock.lastCall![1].onAction());
    expect(annulerPhotoGardee).toHaveBeenCalledWith(ID);
    expect(await screen.findByRole("button", { name: /^Garder la photo/ })).toBeInTheDocument();
  });

  it("échec : le message s'affiche dans la feuille, restée ouverte", async () => {
    vi.mocked(garderPhoto).mockResolvedValue({ ok: false, error: "Stockage plein." });
    const user = rendre([photo()]);
    await user.click(bouton(/^Garder la photo/));
    await user.click(await screen.findByRole("button", { name: "Documents, à trier" }));
    expect(garderPhoto).toHaveBeenCalledWith(ID, null);
    expect(await screen.findByRole("alert")).toHaveTextContent("Stockage plein.");
  });
});
