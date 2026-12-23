import { cleanup, render, screen } from "@testing-library/react";
import { isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MESSAGES_TMDB } from "@/lib/films/tmdb";

const getFiche = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/films", () => ({ getFiche }));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/series/1396",
}));
vi.mock("../../films/[id]/FicheFilmView", () => ({ FicheFilmView: () => null }));

import FicheLoading from "./loading";
import SerieIntrouvable from "./not-found";
import FichePage from "./page";

const page = (id: string) => FichePage({ params: Promise.resolve({ id }) });
type Hydratation = ReactElement<{ state: { queries: { queryKey: unknown }[] }; children: ReactElement<{ media: string; id: number }> }>;

beforeEach(() => {
  getFiche.mockReset();
});
afterEach(cleanup);

describe("fiche d'une série", () => {
  it.each(["abc", "0", "000", "-3", "1.5", "1234567890"])("adresse invalide « %s » : 404 sans interroger TMDB", async (id) => {
    await expect(page(id)).rejects.toThrow("404");
    expect(getFiche).not.toHaveBeenCalled();
  });

  it("précharge la fiche sous la clé des séries", async () => {
    getFiche.mockResolvedValue({ ok: true, data: { fiche: { id: 1396 }, statut: null, mesPlateformes: [] } });
    const rendu = (await page("1396")) as Hydratation;
    expect(getFiche).toHaveBeenCalledWith("serie", 1396);
    expect(rendu.props.state.queries.map((q) => q.queryKey)).toEqual([["films", "fiche", "serie", 1396]]);
    expect(rendu.props.children.props).toEqual({ media: "serie", id: 1396 });
  });

  it("série inconnue de TMDB : 404", async () => {
    getFiche.mockResolvedValue({ ok: false, error: MESSAGES_TMDB.introuvable });
    await expect(page("999999999")).rejects.toThrow("404");
  });

  it("panne passagère : pas de 404, l'écran client propose de réessayer", async () => {
    getFiche.mockResolvedValue({ ok: false, error: MESSAGES_TMDB.indisponible });
    expect(isValidElement(await page("1396"))).toBe(true);
    getFiche.mockRejectedValue(new Error("réseau"));
    expect(isValidElement(await page("1396"))).toBe(true);
  });
});

it("introuvable : message clair et retour vers les séries, sans « Réessayer »", () => {
  render(<SerieIntrouvable />);
  expect(screen.getByRole("heading", { level: 1, name: "Série introuvable" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Retour vers Séries" })).toHaveAttribute("href", "/series");
  expect(screen.queryByRole("button")).toBeNull();
});

it("chargement : le retour vers les séries est déjà utilisable", () => {
  render(<FicheLoading />);
  expect(screen.getByRole("link", { name: "Retour vers Séries" })).toHaveAttribute("href", "/series");
});
