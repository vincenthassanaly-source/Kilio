import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { proposer } from "@/lib/officine/moteur/fournisseurs";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const negocier = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ negocier }));
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));

import { Fournisseurs } from "./Fournisseurs";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const detail = (surcharge: Partial<PartieDetail["etat"]> = {}): PartieDetail => ({
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine: 0, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat: { ...etat, ...surcharge },
  dernierRapport: null,
  historique: [],
});

function afficher(d: PartieDetail) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Fournisseurs detail={d} />
    </QueryClientProvider>,
  );
}

beforeEach(() => negocier.mockReset());
afterEach(cleanup);

describe("Fournisseurs", () => {
  it("présente les trois laboratoires et la remise moyenne", () => {
    afficher(detail());
    for (const nom of ["Générika Santé", "Pharmédis Labs", "Biopharm Génériques"]) {
      expect(screen.getByRole("heading", { name: nom })).toBeInTheDocument();
    }
    expect(screen.getByText(/Remise moyenne obtenue/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Voir sa proposition" })).toHaveLength(3);
  });

  it("affiche la proposition d'un laboratoire puis permet de l'accepter", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);
    expect(await screen.findByText(proposition.texte)).toBeInTheDocument();
    expect(negocier).toHaveBeenCalledWith("p1", "biopharm", 0.5);

    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: true } });
    await userEvent.click(screen.getByRole("button", { name: /^Accepter/ }));
    await waitFor(() => expect(negocier).toHaveBeenLastCalledWith("p1", "biopharm", 0.5, true));
  });

  it("indique quand renégocier si le laboratoire vient d'être négocié", () => {
    const e = { fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.6 } } };
    afficher(detail(e));
    // Délai de 13 semaines après la semaine 0 : l'en-tête affiche « Année 1 · semaine 13 » quand c'est possible.
    expect(screen.getByText(/ne renégociera qu'à partir de « Année 1 · semaine 13 »/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Voir sa proposition" })).toHaveLength(2);
  });
});
