import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";

const creerPartie = vi.hoisted(() => vi.fn());
const listerParties = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ creerPartie, listerParties }));
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...reste }: { href: string; children: React.ReactNode }) => <a href={href} {...reste}>{children}</a> }));

import { OfficineAccueil } from "./OfficineAccueil";

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <OfficineAccueil />
    </QueryClientProvider>,
  );
}

async function ouvrirEtRemplir(nom: string) {
  await userEvent.click(await screen.findByRole("button", { name: /Ajouter une partie/ }));
  await userEvent.type(await screen.findByLabelText("Nom de la partie"), nom);
}

beforeEach(() => {
  creerPartie.mockReset();
  push.mockReset();
  listerParties.mockReset();
  listerParties.mockResolvedValue(ok([]));
});
afterEach(cleanup);

describe("OfficineAccueil : création d'une partie", () => {
  it("referme la feuille (retour arrière de useBackClose) AVANT de naviguer, sinon ce retour annule la navigation", async () => {
    creerPartie.mockResolvedValue(ok({ id: "nouvelle" }));
    const ordre: string[] = [];
    const retour = vi.spyOn(window.history, "back").mockImplementation(() => {
      ordre.push("history.back");
      // Le navigateur déclenche popstate après le retour arrière.
      setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate")), 10);
    });
    push.mockImplementation(() => ordre.push("router.push"));
    afficher();

    await ouvrirEtRemplir("Ma pharmacie");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/officine/nouvelle"));
    expect(ordre).toEqual(["history.back", "router.push"]);
    retour.mockRestore();
  });

  it("navigue quand même si aucun popstate n'arrive (repli)", async () => {
    creerPartie.mockResolvedValue(ok({ id: "repli" }));
    afficher();

    await ouvrirEtRemplir("Sans retour");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/officine/repli"), { timeout: 2000 });
  });

  it("ne crée qu'une partie quand on appuie deux fois, et verrouille le bouton jusqu'à la navigation", async () => {
    let terminer: (r: unknown) => void = () => {};
    creerPartie.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher();

    await ouvrirEtRemplir("Double tap");
    const bouton = screen.getByRole("button", { name: "Ajouter" });
    await userEvent.click(bouton);
    await userEvent.click(bouton);
    expect(creerPartie).toHaveBeenCalledTimes(1);
    // Pendant la création, le bouton le dit (avant : même aspect que désactivé faute de nom).
    expect(bouton).toHaveTextContent("Ajout…");
    expect(bouton).toHaveAttribute("aria-busy", "true");

    terminer(ok({ id: "unique" }));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(creerPartie).toHaveBeenCalledTimes(1);
  });

  it("réactive le bouton quand la création échoue et ne navigue pas", async () => {
    creerPartie.mockResolvedValue(fail("Impossible de créer la partie. Réessaie."));
    afficher();

    await ouvrirEtRemplir("Échec");
    const bouton = screen.getByRole("button", { name: "Ajouter" });
    await userEvent.click(bouton);

    await waitFor(() => expect(bouton).toBeEnabled());
    expect(push).not.toHaveBeenCalled();
  });
});
