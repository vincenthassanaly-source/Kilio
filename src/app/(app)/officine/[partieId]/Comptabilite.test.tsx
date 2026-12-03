import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compteDeResultat, ratiosSurCa } from "@/lib/officine/compta/etats";
import type { ComptabiliteDto } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import { Comptabilite } from "./Comptabilite";

const jouees = simulerSemaines(creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" })), 4);
const resultat = compteDeResultat(jouees.pieces);
const exercice = (annee: number, cloture: boolean) => ({ annee, cloture, debut: `${annee}-01-01`, fin: `${annee}-12-31` });
const compta = (annee: number): ComptabiliteDto =>
  ({
    exercices: [exercice(2027, true), exercice(2028, false)],
    exercice: exercice(annee, annee === 2027),
    compteDeResultat: resultat,
    ratios: ratiosSurCa(resultat),
    bilan: { actif: [], passif: [], totalActif: 0, totalPassif: 0, equilibre: true },
    balance: [],
    journal: [],
    tresorerie: 0,
  }) as unknown as ComptabiliteDto;

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Comptabilite partieId="p1" semaine={60} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  lireComptabilite.mockReset();
  lireComptabilite.mockImplementation(async (_id: string, annee?: number) => ({ ok: true, data: compta(annee ?? 2028) }));
});
afterEach(cleanup);

describe("Comptabilite : changer d'exercice", () => {
  it("garde le sélecteur et l'exercice affiché pendant le chargement du suivant", async () => {
    afficher();
    await screen.findByText(/Exercice 2028 \(en cours\)/);
    let charger: (r: unknown) => void = () => {};
    lireComptabilite.mockReturnValueOnce(new Promise((resolve) => (charger = resolve)));
    await userEvent.click(screen.getByRole("button", { name: "Exercice 2027 clos" }));

    expect(screen.getByRole("button", { name: "Exercice 2027 clos" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Exercice 2028 \(en cours\)/)).toBeInTheDocument(); // pas d'écran vide

    charger({ ok: true, data: compta(2027) });
    expect(await screen.findByText(/Exercice 2027 \(clos\)/)).toBeInTheDocument();
  });

  it("dit l'échec en français et garde le sélecteur pour revenir à un autre exercice", async () => {
    afficher();
    await screen.findByText(/Exercice 2028 \(en cours\)/);
    lireComptabilite.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await userEvent.click(screen.getByRole("button", { name: "Exercice 2027 clos" }));

    expect(await screen.findByText(/Pas de connexion : la comptabilité n'a pas pu être chargée/)).toBeInTheDocument();
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Exercice 2028 en cours" }));
    await waitFor(() => expect(screen.getByText(/Exercice 2028 \(en cours\)/)).toBeInTheDocument());
  });

  it("n'affiche jamais un message technique brut quand l'erreur ne vient pas du serveur de la partie", async () => {
    lireComptabilite.mockRejectedValue(new Error("An unexpected response was received from the server."));
    afficher();
    expect(await screen.findByText("Impossible de charger la comptabilité. Réessayez.")).toBeInTheDocument();
    expect(screen.queryByText(/unexpected response/)).not.toBeInTheDocument();
  });
});
