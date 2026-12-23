import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import type { FilmWatchlist } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";

const actions = vi.hoisted(() => ({
  ajouterALaListe: vi.fn(),
  changerStatutFilm: vi.fn(),
  chercherFilms: vi.fn(),
  definirPlateforme: vi.fn(),
  getFournisseursFr: vi.fn(),
  getGenres: vi.fn(),
  getMesPlateformes: vi.fn(),
  getStatutsFilms: vi.fn(),
  getSuggestions: vi.fn(),
  getWatchlist: vi.fn(),
  recommanderParHumeur: vi.fn(),
  restaurerDansLaListe: vi.fn(),
  retirerDeLaListe: vi.fn(),
}));
vi.mock("@/app/actions/films", () => actions);
vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { ListeFilms } from "./ListeFilms";
import { PlateformesView } from "./plateformes/PlateformesView";
import { RechercheFilms } from "./RechercheFilms";
import { memoriserEtatFilms } from "./etatFilms";
import { FILTRES_VIDES } from "@/lib/films/types";
import { useActionsFilms } from "./useActionsFilms";

const ligne = (id: number, titre: string, partiel: Partial<FilmWatchlist> = {}): FilmWatchlist => ({
  id,
  media: "film",
  titre,
  annee: 2000,
  affiche: null,
  statut: "a_voir",
  ajouteLe: `2026-01-0${id}T00:00:00Z`,
  genres: [18],
  note: 7,
  dispo: null,
  ...partiel,
});
const FILM = { id: 2, media: "film" as const, titre: "Deux", annee: 2000, affiche: null };
const ECHEC = { ok: false, error: "La base ne répond pas." };

let client: QueryClient;
const Cadre = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const titres = () => client.getQueryData<{ films: FilmWatchlist[] }>(queryKeys.filmsListe("film"))?.films.map((f) => f.titre);

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  memoriserEtatFilms("film", { saisie: "", filtres: FILTRES_VIDES, vueListe: "liste", humeur: { ouvert: false, envie: "", resultat: null } });
  actions.getGenres.mockResolvedValue({ ok: true, data: [{ id: 18, nom: "Drame" }] });
  actions.getMesPlateformes.mockResolvedValue({ ok: true, data: [] });
  actions.getStatutsFilms.mockResolvedValue({ ok: true, data: {} });
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  for (const t of getToasts()) dismissToast(t.id);
});

describe("useActionsFilms", () => {
  function amorcer() {
    client.setQueryData(queryKeys.filmsListe("film"), { films: [ligne(1, "Un"), ligne(2, "Deux", { statut: "vu" }), ligne(3, "Trois")], mesPlateformes: [] });
    client.setQueryData(queryKeys.filmsStatuts("film"), { 1: "a_voir", 2: "vu", 3: "a_voir" });
    return renderHook(() => useActionsFilms("film"), { wrapper: Cadre }).result;
  }

  it("remet la ligne à sa place quand le retrait échoue", async () => {
    actions.retirerDeLaListe.mockResolvedValue(ECHEC);
    const hook = amorcer();
    await act(async () => void (await hook.current.retirer(FILM)));
    expect(titres()).toEqual(["Un", "Deux", "Trois"]);
    expect(client.getQueryData(queryKeys.filmsStatuts("film"))).toEqual({ 1: "a_voir", 2: "vu", 3: "a_voir" });
  });

  it("« Annuler » remet la ligne tout de suite, avec son statut et ses dates", async () => {
    const origine = { ajouteLe: "2026-01-02T00:00:00Z", vuLe: null };
    actions.retirerDeLaListe.mockResolvedValue({ ok: true, data: origine });
    actions.restaurerDansLaListe.mockReturnValue(new Promise(() => {}));
    const hook = amorcer();
    await act(async () => void (await hook.current.retirer(FILM)));
    expect(titres()).toEqual(["Un", "Trois"]);
    await act(async () => getToasts().at(-1)?.action?.onAction());
    expect(titres()).toEqual(["Un", "Deux", "Trois"]);
    expect(actions.restaurerDansLaListe).toHaveBeenCalledWith(FILM, "vu", origine);
  });

  it("retrouve le statut « vu » dans la fiche quand les statuts ne sont pas chargés", async () => {
    client.setQueryData(queryKeys.filmsFiche("film", 2), { fiche: {}, statut: "vu", mesPlateformes: [] });
    actions.retirerDeLaListe.mockResolvedValue({ ok: true, data: null });
    actions.restaurerDansLaListe.mockResolvedValue({ ok: true });
    const hook = renderHook(() => useActionsFilms("film"), { wrapper: Cadre }).result;
    await act(async () => void (await hook.current.retirer(FILM)));
    await act(async () => getToasts().at(-1)?.action?.onAction());
    expect(actions.restaurerDansLaListe).toHaveBeenCalledWith(FILM, "vu", null);
  });
});

describe("ListeFilms", () => {
  it("hors ligne, n'affirme pas que la liste est vide", async () => {
    onlineManager.setOnline(false);
    render(<ListeFilms media="film" onDecouvrir={() => {}} />, { wrapper: Cadre });
    expect(await screen.findByText(/Pas de connexion/)).toBeInTheDocument();
    expect(screen.queryByText(/Ta liste est vide/)).not.toBeInTheDocument();
  });

  it("garde la liste affichée quand une relecture échoue", async () => {
    actions.getWatchlist.mockResolvedValue(ECHEC);
    client.setQueryData(queryKeys.filmsListe("film"), { films: [ligne(1, "Un")], mesPlateformes: [] });
    render(<ListeFilms media="film" onDecouvrir={() => {}} />, { wrapper: Cadre });
    await act(async () => void (await client.invalidateQueries({ queryKey: queryKeys.filmsListe("film") })));
    expect(actions.getWatchlist).toHaveBeenCalled();
    expect(screen.getByText("Un")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("RechercheFilms", () => {
  const page = (n: number) => ({ ok: true, data: { films: [], page: n, totalPages: 40, plateformesAppliquees: false } });

  it("après cinq pages vides, propose de continuer au lieu d'annoncer une recherche sans fin", async () => {
    actions.chercherFilms.mockImplementation((_m, _f, n: number) => Promise.resolve(page(n)));
    render(<RechercheFilms media="film" />, { wrapper: Cadre });
    const suite = await screen.findByRole("button", { name: "Chercher plus loin" });
    expect(actions.chercherFilms).toHaveBeenCalledTimes(5);
    expect(screen.queryByText("Recherche en cours…")).not.toBeInTheDocument();
    await userEvent.click(suite);
    await waitFor(() => expect(actions.chercherFilms).toHaveBeenCalledTimes(6));
  });

  it("ne relance pas en boucle une page suivante en échec", async () => {
    actions.chercherFilms.mockImplementation((_m, _f, n: number) => Promise.resolve(n === 1 ? page(1) : ECHEC));
    render(<RechercheFilms media="film" />, { wrapper: Cadre });
    expect(await screen.findByRole("alert")).toHaveTextContent("La base ne répond pas.");
    await new Promise((fin) => setTimeout(fin, 100));
    expect(actions.chercherFilms).toHaveBeenCalledTimes(2);
  });

  it("retrouve la proposition par envie au retour d'une fiche", async () => {
    actions.chercherFilms.mockResolvedValue(page(1));
    actions.recommanderParHumeur.mockResolvedValue({ ok: true, data: { films: [], compris: ["Comédie"], plateformesAppliquees: false } });
    const { unmount } = render(<RechercheFilms media="film" />, { wrapper: Cadre });
    await userEvent.click(screen.getByRole("button", { name: /Décris ton envie/ }));
    await userEvent.type(screen.getByLabelText("Ton envie"), "drôle");
    await userEvent.click(screen.getByRole("button", { name: "Proposer des films" }));
    await screen.findByText("Compris : Comédie");
    unmount();
    render(<RechercheFilms media="film" />, { wrapper: Cadre });
    expect(screen.getByText("Compris : Comédie")).toBeInTheDocument();
    expect(screen.getByLabelText("Ton envie")).toHaveValue("drôle");
    expect(actions.recommanderParHumeur).toHaveBeenCalledTimes(1);
  });
});

describe("PlateformesView", () => {
  it("remet l'interrupteur en place quand l'enregistrement échoue", async () => {
    actions.getFournisseursFr.mockResolvedValue({ ok: true, data: [{ id: 8, nom: "Netflix", logo: null }] });
    actions.definirPlateforme.mockResolvedValue(ECHEC);
    render(<PlateformesView />, { wrapper: Cadre });
    const bouton = await screen.findByRole("switch", { name: "Netflix" });
    await userEvent.click(bouton);
    await waitFor(() => expect(actions.definirPlateforme).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(bouton).not.toBeChecked());
    // Le catalogue ne dépend pas des plateformes choisies : pas de relecture.
    expect(actions.getFournisseursFr).toHaveBeenCalledTimes(1);
  });
});
