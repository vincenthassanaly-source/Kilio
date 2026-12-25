import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

import type { Expliquer } from "./FeuilleExplication";
import { Fournisseurs } from "./Fournisseurs";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const detail = (surcharge: Partial<PartieDetail["etat"]> = {}, historique: PartieDetail["historique"] = []): PartieDetail => ({
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine: 0, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat: { ...etat, ...surcharge },
  dernierRapport: null,
  historique,
});

/** Ouvre chaque laboratoire replié, et la règle. */
function toutOuvrir() {
  for (const b of screen.getAllByRole("button", { expanded: false })) fireEvent.click(b);
}

function afficher(d: PartieDetail, onVoirAchatDirect: () => void = vi.fn(), onExpliquer: Expliquer = vi.fn()) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <Fournisseurs detail={d} onVoirAchatDirect={onVoirAchatDirect} onExpliquer={onExpliquer} />
    </QueryClientProvider>,
  );
  toutOuvrir();
}

const point = (semaine: number, alertes: string[]) => ({ semaine, debut: "2027-12-20", chiffreAffaires: 0, margeBruteGlobale: 0, tresorerie: 0, alertes });
// Engagement de 60 % chez Pharmédis, négocié à la semaine 0 ; la part d'achat direct réelle est de 30 %.
const avecPromesse = (partDirect: number) => ({
  decisions: { ...etat.decisions, partDirectGeneriques: partDirect },
  fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.6 } },
});

beforeEach(() => {
  negocier.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("Fournisseurs", () => {
  it("présente les trois laboratoires et la remise moyenne", () => {
    afficher(detail());
    for (const nom of ["Générika Santé", "Pharmédis Labs", "Biopharm Génériques"]) {
      expect(screen.getByRole("heading", { name: new RegExp(`^${nom}`) })).toBeInTheDocument();
    }
    expect(screen.getByText(/^Remise moyenne/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Voir sa proposition/ })).toHaveLength(3);
  });

  it("affiche la proposition d'un laboratoire puis permet de l'accepter", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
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
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);

    expect(await screen.findByText(/baisserait ta remise de 2,7 points/)).toBeInTheDocument();
    const bouton = screen.getByRole("button", { name: /^Accepter quand même/ });
    expect(bouton.className).not.toMatch(/bg-kcal/); // plus le gros bouton plein
  });

  it("garde le bouton principal pour une offre meilleure ou égale", async () => {
    const base = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.2, remiseProposee: 0.25 }, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);

    const bouton = await screen.findByRole("button", { name: /^Accepter 25,0 %/ });
    expect(bouton.className).toMatch(/bg-kcal/);
    expect(screen.queryByText(/baisserait ta remise/)).not.toBeInTheDocument();
  });

  it("confirme l'accord enregistré et dit quand renégocier", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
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
        <Fournisseurs detail={detail()} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    toutOuvrir();
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
    await screen.findByText(proposition.texte);

    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: true } });
    await userEvent.click(screen.getByRole("button", { name: /^Accepter/ }));
    await waitFor(() => expect(client.invalidateQueries).toHaveBeenCalled());
    expect(screen.queryByText(/Accord enregistré/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]).toBeDisabled();

    relue();
    expect(await screen.findByText(/Accord enregistré/)).toBeInTheDocument();
  });

  it("relit la partie même si l'accord échoue : la réponse a pu se perdre alors qu'il est enregistré", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    const client = new QueryClient();
    const relire = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <Fournisseurs detail={detail()} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    toutOuvrir();
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
    await screen.findByText(proposition.texte);
    negocier.mockResolvedValue({ ok: false, error: "Pas de connexion" });
    await userEvent.click(screen.getByRole("button", { name: /^Accepter/ }));
    await waitFor(() => expect(relire).toHaveBeenCalled());
    expect(screen.queryByText(/Accord enregistré/)).not.toBeInTheDocument();
  });

  it("n'offre plus d'accepter une proposition restée affichée quand le laboratoire devient bloqué", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    const client = new QueryClient();
    const vue = (d: PartieDetail) => (
      <QueryClientProvider client={client}>
        <Fournisseurs detail={d} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>
    );
    const { rerender } = render(vue(detail()));
    toutOuvrir();
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
    await screen.findByRole("button", { name: /^Accepter/ });

    // Accord conclu ailleurs (autre onglet du navigateur) : relue, la carte dit quand renégocier, sans « Accepter » obsolète.
    rerender(vue(detail({ fournisseurs: { ...etat.fournisseurs, biopharm: { ...etat.fournisseurs.biopharm, derniereNegociation: 0 } } })));
    expect(screen.getByText(/ne renégociera qu'à partir de/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Accepter/ })).not.toBeInTheDocument();
  });

  it("avertit avant d'accepter une promesse que la part d'achat direct actuelle ne permet pas de tenir", async () => {
    const ouvrir = vi.fn();
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.3 } }), ouvrir);
    expect(screen.queryByText(/promis contre/)).not.toBeInTheDocument();

    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: "100" } });
    expect(screen.getAllByText(/100 % promis contre 30 % achetés en direct/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "Relever ma part d'achat direct pour Générika Santé" }));
    expect(ouvrir).toHaveBeenCalled();
  });

  it("prévient quand le palier est en danger avant le bilan annuel", () => {
    afficher(detail(avecPromesse(0.3)));
    expect(screen.getByText(/tu as promis 60 % en direct et tu es à 30 %/)).toBeInTheDocument();
    expect(screen.getByText(/dans 51 semaines/)).toBeInTheDocument();
    expect(screen.getByText(/Année 2 · semaine 0/)).toBeInTheDocument();
    // Nouvelle règle : remise de la part tenue (30 % : 28,6 %, plafonnée à la remise actuelle de 28,0 %) moins 3 points.
    expect(screen.getByText(/remise ramenée à 25,0\s%, soit −3,0\spoints, relation −15/)).toBeInTheDocument();
    expect(screen.getByText(/pas de renégociation pendant 13 semaines\). Chaque semaine jouée ainsi, la remise perçue en trop/)).toBeInTheDocument();
  });

  it("dit qu'un palier a été perdu au dernier bilan annuel, même si on a joué +4 d'un coup", () => {
    const historique = [point(52, ["Palier perdu chez Pharmédis Labs : tu avais promis 60 % en direct, tu es à 30 %. Sa remise baisse."])];
    afficher(detail(avecPromesse(0.3), historique));
    expect(screen.getByText(/Palier perdu au bilan annuel/)).toBeInTheDocument();
    // Même date que « Ma semaine » pour le même bilan (position après la semaine jouée).
    expect(screen.getByText(/Année 2 · semaine 0/)).toBeInTheDocument();
  });

  it("n'affiche plus le palier perdu une fois renégocié depuis", () => {
    const historique = [point(52, ["Palier perdu chez Pharmédis Labs : tu avais promis 60 % en direct, tu es à 30 %. Sa remise baisse."])];
    const renegocie = avecPromesse(0.6);
    renegocie.fournisseurs.pharmedis.derniereNegociation = 60;
    afficher(detail(renegocie, historique));
    expect(screen.queryByText(/Palier perdu au bilan annuel/)).not.toBeInTheDocument();
  });

  it("explique la relation ; la promesse préremplie suit la part d'achat direct réglée au-dessus, jusqu'à ce qu'on y touche", () => {
    const client = new QueryClient();
    const vue = (part: number) => (
      <QueryClientProvider client={client}>
        <Fournisseurs detail={detail({ decisions: { ...etat.decisions, partDirectGeneriques: part } })} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>
    );
    const { rerender } = render(vue(0.5));
    toutOuvrir();
    expect(screen.getByText(/La relation \(0 à 100\) mesure la confiance du laboratoire/)).toBeInTheDocument();
    const promesse = (i: number) => screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[i];
    fireEvent.change(promesse(1), { target: { value: "55" } });
    rerender(vue(0.7));
    expect(promesse(0)).toHaveValue("70");
    expect(promesse(1)).toHaveValue("55");
  });

  it("replie les laboratoires sans rien à signaler, et ouvre d'emblée celui dont le palier est en danger", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <Fournisseurs detail={detail(avecPromesse(0.3))} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: /^Pharmédis Labs\s?\(à surveiller\)/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^Générika Santé/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(/tu as promis 60 % en direct et tu es à 30 %/)).toBeVisible();
  });

  it("indique quand renégocier si le laboratoire vient d'être négocié", () => {
    const e = { fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.6 } } };
    afficher(detail(e));
    // Délai de 13 semaines après la semaine 0 : l'en-tête affiche « Année 1 · semaine 13 » quand c'est possible.
    expect(screen.getByText(/ne renégociera qu'à partir de « Année 1 · semaine 13 »/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Voir sa proposition/ })).toHaveLength(2);
  });

  it("une promesse intenable n'est plus l'action mise en avant : « Accepter quand même » et sanction rappelée au-dessus du bouton", async () => {
    const base = proposer(etat, "generika", 1, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.28, remiseProposee: 0.346 }, appliquee: false } });
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } }));
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: "100" } });
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[0]);

    const bouton = await screen.findByRole("button", { name: /^Accepter quand même 34,6 %/ });
    expect(bouton.className).not.toMatch(/bg-kcal/);
    const rappel = screen.getByText(/Promesse intenable/);
    expect(rappel.closest("[role=status]")).not.toBeNull();
    // Remise de la part tenue (50 %, relation 53 après l'accord) : 29,7 %, moins 3 points = 26,7 % (et non plus 34,6 − 3 = 31,6 %).
    expect(rappel.textContent).toMatch(/remise −7,9\spoints/);
    expect(rappel.textContent).toMatch(/26,7\s% au lieu de 34,6\s%/);
    expect(rappel.textContent).toMatch(/refacturée/);
    // Le rappel précède immédiatement le bouton.
    expect(bouton.previousElementSibling?.contains(rappel)).toBe(true);
  });

  it("annonce ce qu'engage l'accord avant le bouton : engagement, blocage de 13 semaines et date du bilan", async () => {
    const base = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.28, remiseProposee: 0.301 }, appliquee: false } });
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } }));
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[2], { target: { value: "60" } });
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);

    expect(await screen.findByRole("button", { name: "Accepter 30,1 % contre 60 % d'achat direct chez Biopharm Génériques" })).toBeInTheDocument();
    const recap = screen.getByText(/En acceptant/);
    expect(recap.textContent).toMatch(/60\s%/);
    expect(recap.textContent).toMatch(/Année 2 · semaine 0/);
    expect(recap.textContent).toMatch(/13 semaines/);
    expect(recap.textContent).toMatch(/Année 1 · semaine 13/);
  });

  it("amène la proposition à l'écran au-dessus de la barre flottante", async () => {
    const proposition = proposer(etat, "biopharm", 0.5, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition, appliquee: false } });
    afficher(detail());
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[2]);
    const bouton = await screen.findByRole("button", { name: /^Accepter/ });
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    expect(bouton.className).toMatch(/scroll-mb-/);
  });

  it("donne aux trois curseurs et aux trois boutons un nom distinct, avec le nom du laboratoire", () => {
    afficher(detail());
    expect(screen.getByRole("button", { name: "Voir sa proposition de Générika Santé" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Voir sa proposition de Biopharm Génériques" })).toBeInTheDocument();
    expect(screen.getByLabelText("Part des génériques que tu promets en direct à Pharmédis Labs")).toBeInTheDocument();
  });

  it("affiche le poids de chaque laboratoire et le plafond légal et ouvre l'explication de la remise au toucher", async () => {
    const comprendre = vi.fn();
    afficher(detail(), undefined, comprendre);
    expect(screen.getByText(/45 % de tes achats directs de génériques/)).toBeInTheDocument();
    expect(screen.getByText(/22 % de tes achats directs de génériques/)).toBeInTheDocument();
    expect(screen.getByText(/plafond légal\s:\s40\s%/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^Remise moyenne/ }));
    expect(comprendre).toHaveBeenCalledWith(expect.objectContaining({ cle: "remiseGeneriques", precision: expect.stringContaining("Plafond légal") }));
  });

  it("palier en danger : avertissement en ambre (réparable) avec un lien vers la part d'achat direct", async () => {
    const ouvrir = vi.fn();
    afficher(detail(avecPromesse(0.3)), ouvrir);
    const alerte = screen.getByText(/tu as promis 60 % en direct/);
    expect(alerte.className).toMatch(/text-warning/);
    expect(alerte.className).not.toMatch(/text-alert/);
    const carte = alerte.closest("li")!;
    await userEvent.click(within(carte).getByRole("button", { name: /achat direct/i }));
    expect(ouvrir).toHaveBeenCalled();
  });

  it("après une sanction : un seul paragraphe rouge, chiffres exacts du bilan, régularisation et ce qui reste acquis", () => {
    const sanctionne = avecPromesse(0.3);
    sanctionne.fournisseurs.pharmedis = {
      ...sanctionne.fournisseurs.pharmedis,
      remise: 0.25,
      engagement: 0.3,
      sanction: { semaine: 51, remiseAvant: 0.351, remiseApres: 0.25, regularisation: 123400 },
    };
    afficher(detail(sanctionne));
    const carte = screen.getByRole("heading", { name: /^Pharmédis Labs/ }).closest("li")!;
    expect(carte.querySelectorAll("p.text-alert")).toHaveLength(1);
    expect(within(carte).queryByText(/promis contre/)).not.toBeInTheDocument();
    const message = within(carte).getByText(/Palier perdu au bilan annuel/);
    expect(message.textContent).toMatch(/Année 2 · semaine 0/);
    expect(message.textContent).toMatch(/de 35,1\s% à 25,0\s% \(−10,1\spoints\)/);
    expect(message.textContent).not.toMatch(/moins 3 points/); // La vraie remise obtenue, sans promettre −3.
    expect(message.textContent).toMatch(/1\s234\s€ HT/);
    expect(message.textContent).not.toMatch(/de départ/);
  });

  it("place les liens vers la part d'achat direct sur leur propre ligne, hors des phrases", () => {
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.3 } }), vi.fn());
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: "100" } });
    for (const lien of screen.getAllByRole("button", { name: /^Relever ma part d'achat direct/ })) {
      expect(lien.closest("p")).toBeNull();
    }
  });

  it.each([
    [40, 0.3],
    [55, 0.45],
    [60, 0.5],
    [80, 0.7],
  ])("à 10 points pile (%i %% promis pour %s), l'interface suit le moteur : la promesse est tenable", (promesse, part) => {
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: part } }));
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: String(promesse) } });
    expect(screen.queryByText(/promis contre .* achetés en direct/)).not.toBeInTheDocument();
  });

  it.each([
    [40, 0.2999],
    [60, 0.4999],
  ])("juste au-delà de 10 points (%i %% promis pour %s), la promesse est intenable", (promesse, part) => {
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: part } }));
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: String(promesse) } });
    expect(screen.getByText(/promis contre .* achetés en direct/)).toBeInTheDocument();
  });

  it("un engagement déjà signé à 10 points pile n'est pas en danger ; un centième de point de plus, si", () => {
    const signe = (part: number) =>
      detail({
        decisions: { ...etat.decisions, partDirectGeneriques: part },
        fournisseurs: { ...etat.fournisseurs, pharmedis: { ...etat.fournisseurs.pharmedis, derniereNegociation: 0, engagement: 0.4 } },
      });
    afficher(signe(0.3));
    expect(screen.queryByText(/tu as promis 40\s% en direct/)).not.toBeInTheDocument();
    cleanup();
    afficher(signe(0.2999));
    expect(screen.getByText(/tu as promis 40\s% en direct et tu es à 30\s%/)).toBeInTheDocument();
  });

  it("avant d'accepter, tout est en ambre : le rouge est réservé à la sanction tombée", async () => {
    const base = proposer(etat, "generika", 1, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.28, remiseProposee: 0.346 }, appliquee: false } });
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } }), vi.fn());
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: "100" } });
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[0]);
    await screen.findByText(/Promesse intenable/);
    const carte = screen.getByRole("heading", { name: /^Générika Santé/ }).closest("li")!;
    expect(carte.querySelectorAll(".text-alert")).toHaveLength(0);
    expect(screen.getByText(/Promesse intenable/).className).toMatch(/text-warning/);
    expect(screen.getByText(/100\s% promis contre/).className).toMatch(/text-warning/);
  });

  it("annonce l'écart réel quand le plancher de 20 % limite la sanction", async () => {
    const base = proposer(etat, "generika", 1, "2027-01-04");
    negocier.mockResolvedValue({ ok: true, data: { proposition: { ...base, remiseActuelle: 0.2, remiseProposee: 0.21 }, appliquee: false } });
    afficher(detail({ decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } }));
    fireEvent.change(screen.getAllByLabelText(/^Part des génériques que tu promets en direct/)[0], { target: { value: "100" } });
    await userEvent.click(screen.getAllByRole("button", { name: /^Voir sa proposition/ })[0]);
    const rappel = await screen.findByText(/Promesse intenable/);
    expect(rappel.textContent).toMatch(/remise −1,0\spoint /);
    expect(rappel.textContent).toMatch(/20,0\s% au lieu de 21,0\s%/);
  });

  it("palier perdu au plancher : la sanction le dit, sans inventer un écart de 3 points", () => {
    const sanctionne = avecPromesse(0.3);
    sanctionne.fournisseurs.pharmedis = {
      ...sanctionne.fournisseurs.pharmedis,
      remise: 0.2,
      engagement: 0.3,
      sanction: { semaine: 51, remiseAvant: 0.21, remiseApres: 0.2, regularisation: 0 },
    };
    afficher(detail(sanctionne));
    const message = screen.getByText(/Palier perdu au bilan annuel/);
    expect(message.textContent).toMatch(/plancher de 20\s%/);
    expect(message.textContent).not.toMatch(/3\spoints/);
  });

  // Relecture du lot 13.
  it("trop-perçu en attente affiché même quand l'engagement est de nouveau tenu (part relevée à 95 % pour 100 % promis)", () => {
    afficher(
      detail({
        semaine: 41,
        decisions: { ...etat.decisions, partDirectGeneriques: 0.95 },
        fournisseurs: { ...etat.fournisseurs, generika: { ...etat.fournisseurs.generika, derniereNegociation: 0, engagement: 1, tropPercu: 258600 } },
      }),
    );
    const carte = screen.getByRole("heading", { name: /^Générika Santé/ }).closest("li")!;
    expect(within(carte).queryByText(/tu as promis/)).not.toBeInTheDocument();
    const note = within(carte).getByText(/Remise perçue en trop depuis le dernier bilan/);
    expect(note.textContent).toMatch(/2\s586\s€ HT/);
    expect(note.textContent).toMatch(/plus de 10\spoints sous ta promesse/);
    expect(note.textContent).toMatch(/Année 2 · semaine 0/);
    expect(note.className).toMatch(/text-warning/);
    // Aucun trop-perçu chez les autres laboratoires : rien d'affiché.
    expect(screen.getAllByText(/Remise perçue en trop depuis le dernier bilan/)).toHaveLength(1);
  });

  it("la sanction bloque la renégociation 13 semaines après le bilan, et la carte le dit", () => {
    const sanctionne = avecPromesse(0.3);
    sanctionne.fournisseurs.pharmedis = {
      ...sanctionne.fournisseurs.pharmedis,
      remise: 0.25,
      engagement: 0.3,
      sanction: { semaine: 51, remiseAvant: 0.351, remiseApres: 0.25, regularisation: 0 },
    };
    afficher(detail({ ...sanctionne, semaine: 52 }));
    const carte = screen.getByRole("heading", { name: /^Pharmédis Labs/ }).closest("li")!;
    expect(within(carte).getByText(/ne renégociera qu'à partir de « Année 2 · semaine 13 »/)).toBeInTheDocument();
  });

  it("n'affiche plus la sanction un an après le bilan (la relation a pu remonter depuis)", () => {
    const ancien = avecPromesse(0.3);
    ancien.fournisseurs.pharmedis = {
      ...ancien.fournisseurs.pharmedis,
      remise: 0.25,
      relation: 43,
      engagement: 0.3,
      sanction: { semaine: 51, remiseAvant: 0.351, remiseApres: 0.25, regularisation: 0 },
    };
    afficher(detail({ ...ancien, semaine: 120 }));
    expect(screen.queryByText(/Palier perdu au bilan annuel/)).not.toBeInTheDocument();
    cleanup();
    afficher(detail({ ...ancien, semaine: 103 }));
    expect(screen.getByText(/Palier perdu au bilan annuel/)).toBeInTheDocument();
  });

  it("la règle de la promesse mène à sa fiche, avec sa source", async () => {
    const comprendre = vi.fn();
    afficher(detail(), undefined, comprendre);
    await userEvent.click(screen.getByRole("button", { name: "Règle et source de l'engagement" }));
    expect(comprendre).toHaveBeenCalledWith(expect.objectContaining({ termeId: "engagement-volume", notions: expect.arrayContaining(["plafond-remise"]) }));
  });

  it("met la remise moyenne en tête et replie la règle complète après les laboratoires : semaines comptées et blocage de 13 semaines", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Fournisseurs detail={detail()} onVoirAchatDirect={vi.fn()} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("region", { name: "Tes laboratoires" }).textContent).toMatch(/^Tes laboratoiresRemise moyenne/);
    const bouton = screen.getByRole("button", { name: /^Tenir sa promesse : la règle/ });
    expect(bouton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/plus de 10\spoints sous ta promesse/)).not.toBeInTheDocument();
    fireEvent.click(bouton);
    const regle = bouton.closest("section")!;
    expect(regle.textContent).toMatch(/plus de 10\spoints sous ta promesse/);
    expect(regle.textContent).toMatch(/13\ssemaines/);
  });
});
