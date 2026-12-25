import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GLOSSAIRE, LIBELLES_CONFIANCE, NIVEAUX_CONFIANCE } from "@/lib/officine/pedagogie/glossaire";

vi.mock("@/app/actions/officine", () => ({ lireComptabilite: vi.fn(() => new Promise(() => {})) }));

import type { Expliquer } from "./FeuilleExplication";
import { Glossaire } from "./Glossaire";
import { Livres } from "./Livres";

function afficher(aDejaJoue = false, onExpliquer: Expliquer = vi.fn()) {
  return render(<Glossaire aDejaJoue={aDejaJoue} onExpliquer={onExpliquer} />);
}

afterEach(cleanup);

describe("Glossaire : fiabilité", () => {
  it("écrit le sens des niveaux de confiance A, B, C et N, lisible sans survol, dès le départ de la partie", async () => {
    afficher();
    await userEvent.click(screen.getByRole("button", { name: /^D'où viennent les chiffres et les règles \?/ }));
    for (const [niveau, texte] of Object.entries(LIBELLES_CONFIANCE)) {
      // Le niveau est dans un <strong> : on cherche la ligne par son texte propre (après « : »), puis on vérifie la ligne entière.
      const ligne = screen.getByText((contenu, element) => element?.tagName === "LI" && contenu.includes(texte));
      expect(ligne).toHaveTextContent(`${NIVEAUX_CONFIANCE[niveau as keyof typeof NIVEAUX_CONFIANCE]} (${niveau}) : ${texte}`);
    }
  });

  it("la légende se déplie par un bouton d'au moins 44 px avec le chevron maison", () => {
    afficher();
    const bouton = screen.getByRole("button", { name: /^D'où viennent les chiffres/ });
    expect(bouton.className).toMatch(/min-h-14/);
    expect(bouton).toHaveAttribute("aria-expanded", "false");
    expect(bouton.querySelector("svg")).not.toBeNull();
  });

  it("dit le niveau de confiance en mots clairs, et son sens dans le texte du badge (lu par un lecteur d'écran), seulement une fois la notion ouverte", async () => {
    afficher();
    expect(screen.queryByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Marge dégressive lissée/ }));
    expect(screen.queryByText(/^Confiance [ABCN]/)).not.toBeInTheDocument();
    const badge = screen.getAllByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/, { selector: "span" })[0];
    expect(badge.textContent).toMatch(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu) : .{10,}/);
  });
});

describe("Glossaire : notions", () => {
  it("liste toutes les notions, repliées", () => {
    afficher();
    expect(screen.getByRole("status")).toHaveTextContent(`${GLOSSAIRE.length} notions sur ${GLOSSAIRE.length}`);
    const tfr = screen.getByRole("button", { name: /Tarif forfaitaire de responsabilité/ });
    expect(tfr).toHaveAttribute("aria-expanded", "false");
  });

  it("déplie une notion : définition, pourquoi c'est important, source et confiance", async () => {
    afficher();
    await userEvent.click(screen.getByRole("button", { name: /Marge dégressive lissée/ }));
    expect(screen.getByText(/Barème qui fixe la marge de l'officine/)).toBeInTheDocument();
    expect(screen.getByText("Pourquoi c'est important")).toBeInTheDocument();
    expect(screen.getAllByText("Source officielle", { selector: "span" })[0]).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Arrêté du 12 novembre 2018/ })).toBeInTheDocument();
  });

  it("filtre par recherche, sans tenir compte des accents", async () => {
    afficher();
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "degressive");
    expect(screen.getByRole("button", { name: /Marge dégressive lissée/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Démarque/ })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(`1 notion sur ${GLOSSAIRE.length}`);

    await userEvent.clear(screen.getByRole("searchbox", { name: "Rechercher une notion" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "zzzz");
    expect(screen.getByText("Aucune notion ne correspond à cette recherche.")).toBeInTheDocument();
  });

  it("trouve « fond de roulement » au singulier, dit quand les résultats ne sont que voisins, et propose de tout réafficher", async () => {
    afficher();
    const champ = screen.getByRole("searchbox", { name: "Rechercher une notion" });
    await userEvent.type(champ, "fond de roulement");
    expect(screen.getByRole("button", { name: /^Fonds de roulement/ })).toBeInTheDocument();
    expect(screen.queryByText(/Aucune notion ne porte ce nom/)).not.toBeInTheDocument();

    await userEvent.clear(champ);
    await userEvent.type(champ, "trésorerie");
    // Dite dans la région annoncée, avec le nombre de résultats.
    expect(screen.getByRole("status")).toHaveTextContent("Aucune notion ne porte ce nom. Celles qui en parlent :")

    await userEvent.clear(champ);
    await userEvent.type(champ, "zzzz");
    await userEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
    expect(champ).toHaveValue("");
    // Le bouton disparaît : le focus revient au champ au lieu de tomber sur la page.
    expect(champ).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(`${GLOSSAIRE.length} notions sur ${GLOSSAIRE.length}`);
  });

  it("annonce honnêtement un chiffre voisin (fonds de roulement → banque) et, avant la première semaine, dit quand le chiffre apparaîtra", async () => {
    const onExpliquer = vi.fn<Expliquer>();
    afficher(true, onExpliquer);
    await userEvent.click(screen.getByRole("button", { name: /^Fonds de roulement/ }));
    await userEvent.click(screen.getByRole("button", { name: "Voir le chiffre lié : ce que tu as en banque" }));
    expect(onExpliquer).toHaveBeenLastCalledWith({ cle: "tresorerie" });
    await userEvent.click(screen.getByRole("button", { name: /^Marge brute globale/ }));
    await userEvent.click(screen.getByRole("button", { name: "Voir le chiffre de ta semaine" }));
    expect(onExpliquer).toHaveBeenLastCalledWith({ cle: "margeBruteGlobale" });
    cleanup();
    afficher(false);
    await userEvent.click(screen.getByRole("button", { name: /^Marge brute globale/ }));
    expect(screen.queryByRole("button", { name: /^Voir le chiffre/ })).not.toBeInTheDocument();
    expect(screen.getByText("Le chiffre apparaîtra après ta première semaine jouée.")).toBeInTheDocument();
  });

  it("garde la recherche et les notions ouvertes pendant un détour par les comptes", async () => {
    window.history.replaceState(null, "", "/officine/p1?onglet=livres&vue=glossaire");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Livres partieId="p1" semaine={4} onExpliquer={vi.fn()} />
      </QueryClientProvider>,
    );
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "marge");
    await userEvent.click(screen.getByRole("button", { name: /^Marge brute globale/ }));
    await userEvent.click(screen.getByRole("button", { name: "Bilan" }));
    expect(screen.queryByRole("searchbox", { name: "Rechercher une notion" })).not.toBeInTheDocument();
    expect(window.location.search).toBe("?onglet=livres&vue=bilan");
    await userEvent.click(screen.getByRole("button", { name: "Glossaire" }));
    expect(screen.getByRole("searchbox", { name: "Rechercher une notion" })).toHaveValue("marge");
    expect(screen.getByRole("button", { name: /^Marge brute globale/, expanded: true })).toBeInTheDocument();
  });
});
