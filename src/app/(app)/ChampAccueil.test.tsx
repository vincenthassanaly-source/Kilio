import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChampAccueil } from "./ChampAccueil";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/actions/recherche", () => ({ rechercheGlobale: vi.fn(async () => []) }));
// La barre seulement : « À classer » a ses propres tests (BlocAClasser.test.tsx).
vi.mock("./BlocAClasser", () => ({ BlocAClasser: () => null }));
vi.mock("@/lib/captures/locales", () => ({ capturer: vi.fn(async () => true) }));

import { capturer } from "@/lib/captures/locales";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function rendre() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChampAccueil />
    </QueryClientProvider>
  );
}

const champ = () => screen.getByPlaceholderText(/Ajoute…/) as HTMLInputElement;

describe("ChampAccueil", () => {
  it("un seul champ : saisie « Ajoute… » par défaut, recherche au choix", () => {
    rendre();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(champ()).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mode ajout" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Mode recherche" }));

    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByPlaceholderText(/Ajoute…/)).toBeNull();
    expect(screen.getByRole("button", { name: "Mode recherche" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("garde le texte tapé en changeant de mode", () => {
    rendre();
    fireEvent.change(champ(), { target: { value: "dentiste" } });
    fireEvent.click(screen.getByRole("button", { name: "Mode recherche" }));
    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("dentiste");
    fireEvent.click(screen.getByRole("button", { name: "Mode ajout" }));
    expect(champ().value).toBe("dentiste");
  });

  it("rien à envoyer : bouton inactif, aucune capture", () => {
    rendre();
    expect(screen.getByRole("button", { name: "Ajouter" })).toBeDisabled();
    fireEvent.change(champ(), { target: { value: "   " } });
    fireEvent.submit(screen.getByRole("form", { name: "Ajouter en langage naturel" }));
    expect(capturer).not.toHaveBeenCalled();
  });

  it("l'envoi vide le champ aussitôt, sans attendre le serveur", () => {
    vi.mocked(capturer).mockReturnValue(new Promise(() => {}));
    rendre();
    for (const phrase of ["dentiste", "acheter du pain"]) {
      fireEvent.change(champ(), { target: { value: phrase } });
      fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
      expect(champ().value).toBe("");
    }
    expect(vi.mocked(capturer).mock.calls.map(([, texte]) => texte)).toEqual(["dentiste", "acheter du pain"]);
  });

  it("phrase impossible à garder : elle revient dans le champ avec un message, effacé dès la correction", async () => {
    vi.mocked(capturer).mockResolvedValue(false);
    rendre();
    fireEvent.change(champ(), { target: { value: "dentiste" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de garder ta phrase");
    expect(champ().value).toBe("dentiste");
    fireEvent.change(champ(), { target: { value: "dentiste 10h" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
