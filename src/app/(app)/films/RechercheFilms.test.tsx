import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { chercherFilms } from "@/app/actions/films";
import { memoriserEtatFilms } from "./etatFilms";
import { FILTRES_VIDES } from "@/lib/films/types";
import { RechercheFilms } from "./RechercheFilms";

vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("@/app/actions/films", () => ({
  chercherFilms: vi.fn(),
  getGenres: vi.fn(async () => ({ ok: true, data: [] })),
  getMesPlateformes: vi.fn(async () => ({ ok: true, data: [{ id: 8, nom: "Netflix", logo: null }] })),
  getStatutsFilms: vi.fn(async () => ({ ok: true, data: {} })),
}));

const page = (n: number, totalPages = 40) => ({ ok: true as const, data: { films: [], page: n, totalPages, plateformesAppliquees: true } });

function afficher(media: "film" | "serie" = "film") {
  memoriserEtatFilms(media, { saisie: "dune", filtres: { ...FILTRES_VIDES, requete: "dune", mesPlateformes: true } });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RechercheFilms media={media} />
    </QueryClientProvider>
  );
}

beforeEach(() => vi.mocked(chercherFilms).mockReset());
afterEach(cleanup);

describe("RechercheFilms : pages vides", () => {
  it("s'arrête après cinq pages vides et propose de continuer", async () => {
    vi.mocked(chercherFilms).mockImplementation(async (_m, _f, p) => page(p));
    afficher();
    const continuer = await screen.findByRole("button", { name: "Continuer la recherche" });
    expect(chercherFilms).toHaveBeenCalledTimes(5);
    expect(screen.queryByText("Recherche en cours…")).toBeNull();
    fireEvent.click(continuer);
    await waitFor(() => expect(chercherFilms).toHaveBeenCalledTimes(6));
  });

  it("une page en échec n'est pas redemandée en boucle", async () => {
    vi.mocked(chercherFilms).mockImplementation(async (_m, _f, p) => (p === 1 ? page(1) : { ok: false, error: "TMDB ne répond pas" }));
    afficher();
    await screen.findByText("TMDB ne répond pas");
    await new Promise((r) => setTimeout(r, 100));
    expect(chercherFilms).toHaveBeenCalledTimes(2);
  });

  it("accorde le bouton au féminin pour les séries", async () => {
    vi.mocked(chercherFilms).mockImplementation(async (_m, _f, p) => page(p, 1));
    afficher("serie");
    expect(await screen.findByRole("button", { name: "Voir toutes les séries" })).toBeTruthy();
  });
});
