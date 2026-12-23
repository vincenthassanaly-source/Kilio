import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { changerStatutFilm, restaurerDansLaListe, retirerDeLaListe } from "@/app/actions/films";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import type { FilmWatchlist } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { useActionsFilms } from "./useActionsFilms";

vi.mock("@/app/actions/films", () => ({
  ajouterALaListe: vi.fn(),
  changerStatutFilm: vi.fn(),
  restaurerDansLaListe: vi.fn(),
  retirerDeLaListe: vi.fn(),
}));

const film = (id: number, statut: "a_voir" | "vu"): FilmWatchlist => ({
  id, media: "film", titre: `Film ${id}`, annee: 2020, affiche: null, statut, ajouteLe: "2026-01-01T00:00:00Z", genres: null, note: null, dispo: null,
});

let client: QueryClient;
const enveloppe = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const liste = () => client.getQueryData<{ films: FilmWatchlist[] }>(queryKeys.filmsListe("film"))!.films;
const aRetirer = { id: 2, media: "film" as const, titre: "Film 2", annee: 2020, affiche: null };

beforeEach(() => {
  client = new QueryClient();
  // « Ma liste » affichée sans que les statuts aient été chargés.
  client.setQueryData(queryKeys.filmsListe("film"), { films: [film(1, "a_voir"), film(2, "vu"), film(3, "a_voir")], mesPlateformes: [] });
});
afterEach(() => {
  vi.clearAllMocks();
  getToasts().forEach((t) => dismissToast(t.id));
});

describe("useActionsFilms sans statuts en cache", () => {
  it("un changement refusé remet la ligne dans son état, sans la faire disparaître", async () => {
    vi.mocked(changerStatutFilm).mockResolvedValue({ ok: false, error: "non" });
    const { result } = renderHook(() => useActionsFilms("film"), { wrapper: enveloppe });
    await act(async () => void (await result.current.marquer(1, "vu")));
    expect(liste().map((f) => [f.id, f.statut])).toEqual([[1, "a_voir"], [2, "vu"], [3, "a_voir"]]);
  });

  it("un retrait refusé remet la ligne à sa place", async () => {
    vi.mocked(retirerDeLaListe).mockResolvedValue({ ok: false, error: "non" });
    const { result } = renderHook(() => useActionsFilms("film"), { wrapper: enveloppe });
    await act(async () => void (await result.current.retirer(aRetirer)));
    expect(liste().map((f) => f.id)).toEqual([1, 2, 3]);
  });

  it("« Annuler » remet un film vu avec son statut et ses dates d'origine", async () => {
    const origine = { statut: "vu" as const, ajouteLe: "2026-01-01T00:00:00Z", vuLe: "2026-02-01T00:00:00Z" };
    vi.mocked(retirerDeLaListe).mockResolvedValue({ ok: true, data: origine });
    vi.mocked(restaurerDansLaListe).mockResolvedValue({ ok: true, data: undefined });
    const { result } = renderHook(() => useActionsFilms("film"), { wrapper: enveloppe });
    await act(async () => void (await result.current.retirer(aRetirer)));
    expect(liste().map((f) => f.id)).toEqual([1, 3]);
    await act(async () => getToasts().at(-1)!.action!.onAction());
    await waitFor(() => expect(restaurerDansLaListe).toHaveBeenCalledWith(aRetirer, origine));
    expect(liste().map((f) => [f.id, f.statut])).toEqual([[1, "a_voir"], [2, "vu"], [3, "a_voir"]]);
  });

  it("ne crée pas de cache de statuts partiel", async () => {
    vi.mocked(changerStatutFilm).mockResolvedValue({ ok: true, data: undefined });
    const { result } = renderHook(() => useActionsFilms("film"), { wrapper: enveloppe });
    await act(async () => void (await result.current.marquer(1, "vu")));
    expect(client.getQueryData(queryKeys.filmsStatuts("film"))).toBeUndefined();
  });
});
