import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
const detail = (surcharge: Partial<PartieDetail["etat"]> = {}, historique: PartieDetail["historique"] = []): PartieDetail => ({
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine: 0, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat: { ...etat, ...surcharge },
  dernierRapport: null,
  historique,
});

function afficher(d: PartieDetail, onOuvrirReglages?: () => void) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Fournisseurs detail={d} onOuvrirReglages={onOuvrirReglages} />
    </QueryClientProvider>,
  );
}

const point = (semaine: number, alertes: string[]) => ({ semaine, debut: "2027-12-20", chiffreAffaires: 0, margeBruteGlobale: 0, tresorerie: 0, alertes });
// Engagement de 60 % chez Pharmédis, négocié à la semaine 0 ; la part d'achat direct réelle est de 30 %.
const avecPromesse = (partDirect: number) => ({
  decisions: { ...etat.decisions, partDirectGeneriques: partDirect },
  fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.6 } },
});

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

  it("ne met plus en avant une offre moins bonne que les conditions actuelles : bouton secondaire et avertissement chiffré", async () => {
    const base = proposer(etat, "biopharm", 0.5, "2027-01-04");
    const perdante = { ...base, remiseActuelle: 0.28, remiseProposee: 0.253, texte: "Biopharm ne ferait que 25,3 %. Mieux vaut ne pas accepter." };
    negocier.mockResolvedValue({ ok: true, data: { proposition: perdante, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);

    expect(await screen.findByText(/baisserait votre remise de 2,7 points/)).toBeInTheDocument();
    const bouton = screen.getByRole("button", { name: /^Accepter quand même/ });
    expect(bouton.className).not.toMatch(/bg-kcal/); // plus le gros bouton plein
  });

  it("garde le bouton principal pour une offre meilleure ou égale", async () => {
    const base = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.2, remiseProposee: 0.25 }, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);

    const bouton = await screen.findByRole("button", { name: /^Accepter 25,0 %/ });
    expect(bouton.className).toMatch(/bg-kcal/);
    expect(screen.queryByText(/baisserait votre remise/)).not.toBeInTheDocument();
  });

  it("confirme l'accord enregistré et dit quand renégocier", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);
    await screen.findByText(proposition.texte);

    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: true } });
    await userEvent.click(screen.getByRole("button", { name: /^Accepter/ }));
    expect(await screen.findByText(/Accord enregistré : remise .*engagement 50 %.*dans 13 semaines/)).toBeInTheDocument();
  });

  it("ne confirme l'accord qu'une fois la carte relue, et la garde occupée d'ici là", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    const client = new QueryClient();
    let relue: () => void = () => {};
    vi.spyOn(client, "invalidateQueries").mockReturnValue(new Promise<void>((resolve) => (relue = resolve)));
    render(
      <QueryClientProvider client={client}>
        <Fournisseurs detail={detail()} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);
    await screen.findByText(proposition.texte);

    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: true } });
    await userEvent.click(screen.getByRole("button", { name: /^Accepter/ }));
    await waitFor(() => expect(client.invalidateQueries).toHaveBeenCalled());
    expect(screen.queryByText(/Accord enregistré/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]).toBeDisabled();

    relue();
    expect(await screen.findByText(/Accord enregistré/)).toBeInTheDocument();
  });

  it("n'offre plus d'accepter une proposition restée affichée quand le laboratoire devient bloqué", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    const client = new QueryClient();
    const vue = (d: PartieDetail) => (
      <QueryClientProvider client={client}>
        <Fournisseurs detail={d} />
      </QueryClientProvider>
    );
    const { rerender } = render(vue(detail()));
    await userEvent.click(screen.getAllByRole("button", { name: "Voir sa proposition" })[2]);
    await screen.findByRole("button", { name: /^Accepter/ });

    // Accord conclu ailleurs (autre onglet du navigateur) : relue, la carte dit quand renégocier, sans « Accepter » obsolète.
    rerender(vue(detail({ fournisseurs: { ...etat.fournisseurs, biopharm: { ...etat.fournisseurs.biopharm, derniereNegociation: 0 } } })));
    expect(screen.getByText(/ne renégociera qu'à partir de/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Accepter/ })).not.toBeInTheDocument();
  });

  it("avertit avant d'accepter une promesse que la part d'achat direct actuelle ne permet pas de tenir", async () => {
    const ouvrir = vi.fn();
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.3 } }), ouvrir);
    expect(screen.queryByText(/à plus de 10 points d'écart, le palier sera perdu/)).not.toBeInTheDocument();

    fireEvent.change(screen.getAllByLabelText("Part des génériques que vous promettez en direct")[0], { target: { value: "100" } });
    expect(screen.getAllByText(/100 % promis contre 30 % achetés en direct/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole("button", { name: "Ouvrir les réglages" })[0]);
    expect(ouvrir).toHaveBeenCalled();
  });

  it("prévient quand le palier est en danger avant le bilan annuel", () => {
    afficher(detail(avecPromesse(0.3)));
    expect(screen.getByText(/vous avez promis 60 % en direct et vous êtes à 30 %/)).toBeInTheDocument();
    expect(screen.getByText(/dans 51 semaines/)).toBeInTheDocument();
    expect(screen.getByText(/remise −3 points, relation −15/)).toBeInTheDocument();
  });

  it("dit qu'un palier a été perdu au dernier bilan annuel, même si on a joué +4 d'un coup", () => {
    const historique = [point(52, ["Palier perdu chez Pharmédis Labs : vous aviez promis 60 % en direct, vous êtes à 30 %. Sa remise baisse."])];
    afficher(detail(avecPromesse(0.3), historique));
    expect(screen.getByText(/Palier perdu au bilan annuel/)).toBeInTheDocument();
    expect(screen.getByText(/Année 1 · semaine 51/)).toBeInTheDocument();
  });

  it("n'affiche plus le palier perdu une fois renégocié depuis", () => {
    const historique = [point(52, ["Palier perdu chez Pharmédis Labs : vous aviez promis 60 % en direct, vous êtes à 30 %. Sa remise baisse."])];
    const renegocie = avecPromesse(0.6);
    renegocie.fournisseurs.pharmedis.derniereNegociation = 60;
    afficher(detail(renegocie, historique));
    expect(screen.queryByText(/Palier perdu au bilan annuel/)).not.toBeInTheDocument();
  });

  it("explique la relation et propose d'aller régler la part d'achat direct", async () => {
    const ouvrir = vi.fn();
    afficher(detail(), ouvrir);
    expect(screen.getByText(/La relation \(0 à 100\) mesure la confiance du laboratoire/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Modifier dans Réglages" }));
    expect(ouvrir).toHaveBeenCalledTimes(1);
  });

  it("indique quand renégocier si le laboratoire vient d'être négocié", () => {
    const e = { fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.6 } } };
    afficher(detail(e));
    // Délai de 13 semaines après la semaine 0 : l'en-tête affiche « Année 1 · semaine 13 » quand c'est possible.
    expect(screen.getByText(/ne renégociera qu'à partir de « Année 1 · semaine 13 »/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Voir sa proposition" })).toHaveLength(2);
  });
});
