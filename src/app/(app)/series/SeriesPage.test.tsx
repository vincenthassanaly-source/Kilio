import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilmListe, FilmWatchlist } from "@/lib/films/types";

const actions = vi.hoisted(() => ({
  chercherFilms: vi.fn(),
  getGenres: vi.fn(),
  getMesPlateformes: vi.fn(),
  getStatutsFilms: vi.fn(),
  getSuggestions: vi.fn(),
  getWatchlist: vi.fn(),
  recommanderParHumeur: vi.fn(),
  ajouterALaListe: vi.fn(),
  changerStatutFilm: vi.fn(),
  retirerDeLaListe: vi.fn(),
  restaurerDansLaListe: vi.fn(),
}));
vi.mock("@/app/actions/films", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/series" }));

import { memoriserEtatFilms } from "../films/etatFilms";
import SeriesLoading from "./loading";
import SeriesPage from "./page";

const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data });
const echec = (error: string) => Promise.resolve({ ok: false as const, error });

const serie: FilmListe = { id: 1396, titre: "Breaking Bad", annee: 2008, affiche: null, note: 8.9, genreIds: [18], resume: "", dureeMin: 45, dispo: null };
const enListe: FilmWatchlist = { id: 1396, media: "serie", titre: "Breaking Bad", annee: 2008, affiche: null, statut: "a_voir", ajouteLe: "2026-12-01T10:00:00Z", genres: [18], note: 8.9, dispo: null };

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SeriesPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  memoriserEtatFilms("serie", { onglet: "decouvrir", sousOnglet: "a_voir", saisie: "" });
  actions.chercherFilms.mockImplementation(() => ok({ films: [serie], page: 1, totalPages: 1, plateformesAppliquees: false }));
  actions.getGenres.mockImplementation(() => ok([{ id: 18, nom: "Drame" }]));
  actions.getMesPlateformes.mockImplementation(() => ok([]));
  actions.getStatutsFilms.mockImplementation(() => ok({}));
  actions.getWatchlist.mockImplementation(() => ok({ films: [], mesPlateformes: [] }));
  actions.ajouterALaListe.mockImplementation(() => ok(undefined));
});

afterEach(cleanup);

describe("page Séries", () => {
  it("ne demande que des séries et mène à leurs fiches", async () => {
    afficher();
    const lien = await screen.findByRole("link", { name: /Breaking Bad/ });
    expect(lien).toHaveAttribute("href", "/series/1396");
    for (const lecture of [actions.chercherFilms, actions.getGenres, actions.getStatutsFilms]) {
      expect(lecture.mock.calls.every(([media]) => media === "serie")).toBe(true);
    }
    expect(screen.getByRole("link", { name: "Séries" })).toHaveAttribute("aria-current", "page");
  });

  it("ajoute une série avec le type « serie » (un id TMDB n'est unique que par type)", async () => {
    afficher();
    fireEvent.click(await screen.findByRole("button", { name: "Ajouter « Breaking Bad » à ma liste" }));
    await waitFor(() => expect(actions.ajouterALaListe).toHaveBeenCalledWith(expect.objectContaining({ id: 1396, media: "serie" })));
  });

  it("propose des durées d'épisode dans les filtres", async () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Filtres/ }));
    const duree = screen.getByLabelText("Durée d'un épisode");
    expect(within(duree).getAllByRole("option").map((o) => o.textContent)).toEqual(["Toutes", "30 min ou moins", "45 min ou moins", "1 h ou moins"]);
    await screen.findByRole("link", { name: /Breaking Bad/ });
  });

  it("liste vide : le message parle de séries et ramène à « Découvrir »", async () => {
    memoriserEtatFilms("serie", { onglet: "liste" });
    afficher();
    fireEvent.click(await screen.findByRole("button", { name: "Découvrir des séries" }));
    expect(await screen.findByRole("searchbox", { name: "Rechercher une série par titre" })).toBeVisible();
  });

  it("panne : l'erreur s'affiche et « Réessayer » recharge la liste", async () => {
    memoriserEtatFilms("serie", { onglet: "liste" });
    actions.getWatchlist.mockImplementationOnce(() => echec("La base de données ne répond pas."));
    actions.getWatchlist.mockImplementation(() => ok({ films: [enListe], mesPlateformes: [] }));
    afficher();
    expect(await screen.findByRole("alert")).toHaveTextContent("La base de données ne répond pas.");
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("link", { name: /Breaking Bad/ })).toHaveAttribute("href", "/series/1396");
  });
});

it("chargement : la bascule vers les films est déjà utilisable", () => {
  render(<SeriesLoading />);
  expect(screen.getByRole("heading", { level: 1, name: "Films et séries" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Films" })).toHaveAttribute("href", "/films");
});
