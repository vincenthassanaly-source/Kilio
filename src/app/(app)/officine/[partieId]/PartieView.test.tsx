import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const avancerPartie = vi.hoisted(() => vi.fn());
const chargerPartie = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ avancerPartie, chargerPartie }));
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
// Les onglets ont leurs propres tests : ici on ne vérifie que le cadre de la partie.
vi.mock("./TableauDeBord", () => ({ TableauDeBord: () => <p>Contenu du bord</p> }));
const viderReglages = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("./Reglages", async () => {
  const { useEffect } = await import("react");
  return {
    Reglages: ({ avantJeu }: { avantJeu?: (vider: (() => Promise<void>) | null) => void }) => {
      useEffect(() => {
        avantJeu?.(viderReglages);
        return () => avantJeu?.(null);
      }, [avantJeu]);
      return <p>Contenu des réglages</p>;
    },
  };
});
vi.mock("./Fournisseurs", () => ({ Fournisseurs: () => null }));
vi.mock("./Comptabilite", () => ({ Comptabilite: () => null }));
vi.mock("./Comprendre", () => ({ Comprendre: () => null }));

import { PartieView } from "./PartieView";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const detail: PartieDetail = {
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine: 0, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat,
  dernierRapport: null,
  historique: [],
};

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PartieView partieId="p1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  avancerPartie.mockReset();
  chargerPartie.mockReset();
  chargerPartie.mockResolvedValue(ok(detail));
});
afterEach(cleanup);

describe("PartieView : retour d'information quand on joue des semaines", () => {
  it("annonce le calcul, garde le focus sur le bouton touché, ignore un second tap, puis annonce le résultat", async () => {
    let terminer: (r: unknown) => void = () => {};
    avancerPartie.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher();

    const bouton = await screen.findByRole("button", { name: "+13 semaines" });
    await userEvent.click(bouton);

    // Pendant le calcul : message visible et annoncé, contenu déclaré occupé, bouton inactif MAIS toujours focalisé.
    expect(await screen.findByRole("status")).toHaveTextContent("Calcul de 13 semaines…");
    expect(bouton).toHaveAttribute("aria-disabled", "true");
    expect(bouton).toHaveFocus();
    expect(screen.getByText("Contenu du bord").parentElement).toHaveAttribute("aria-busy", "true");

    await userEvent.click(bouton);
    expect(avancerPartie).toHaveBeenCalledTimes(1);

    terminer(ok({ semaine: 13 }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("13 semaines jouées."));
    expect(bouton).toHaveAttribute("aria-disabled", "false");
  });

  it("enregistre le réglage en attente AVANT de jouer, pour que la semaine parte avec les valeurs affichées", async () => {
    const ordre: string[] = [];
    viderReglages.mockReset();
    viderReglages.mockImplementation(async () => void ordre.push("réglages enregistrés"));
    avancerPartie.mockImplementation(async () => {
      ordre.push("semaine jouée");
      return ok({ semaine: 1 });
    });
    afficher();

    await userEvent.click(await screen.findByRole("button", { name: "Réglages" }));
    await userEvent.click(screen.getByRole("button", { name: "Semaine suivante" }));

    await waitFor(() => expect(avancerPartie).toHaveBeenCalledTimes(1));
    expect(ordre).toEqual(["réglages enregistrés", "semaine jouée"]);
  });

  it("n'annonce aucun succès quand la semaine n'a pas pu être jouée", async () => {
    avancerPartie.mockResolvedValue(fail("Impossible de jouer la semaine. Réessaie."));
    afficher();

    await userEvent.click(await screen.findByRole("button", { name: "Semaine suivante" }));

    await waitFor(() => expect(avancerPartie).toHaveBeenCalledWith("p1", 1));
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());
  });
});
