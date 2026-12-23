import { act, cleanup, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBackClose } from "./useBackClose";

// Simule le bouton Retour : le navigateur revient sur l'entrée précédente
// (sans token), puis émet popstate.
function retour() {
  act(() => {
    window.history.replaceState(null, "", window.location.href);
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  });
}

// Même câblage que l'agenda : deux fenêtres, une seule entrée d'historique.
function Fenetres() {
  const [menu, setMenu] = useState(false);
  const [evenement, setEvenement] = useState(false);
  useBackClose(menu || evenement, () => {
    setMenu(false);
    setEvenement(false);
  });
  return (
    <div>
      <button onClick={() => setEvenement(true)}>ouvrir-evenement</button>
      <button onClick={() => setMenu(true)}>ouvrir-menu</button>
      <button onClick={() => setEvenement(false)}>fermer-evenement</button>
      {evenement && <p>fenetre-evenement</p>}
      {menu && <p>fenetre-menu</p>}
    </div>
  );
}

describe("useBackClose", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("pousse une entrée d'historique à l'ouverture et pas avant", () => {
    const { getByText } = render(<Fenetres />);
    const avant = window.history.length;
    act(() => getByText("ouvrir-evenement").click());
    expect(window.history.length).toBe(avant + 1);
    expect((window.history.state as { backCloseToken?: string }).backCloseToken).toBeTruthy();
  });

  it("Retour ferme la fenêtre Événement au lieu de quitter la page", () => {
    const { getByText, queryByText } = render(<Fenetres />);
    act(() => getByText("ouvrir-evenement").click());
    expect(queryByText("fenetre-evenement")).not.toBeNull();

    retour();

    expect(queryByText("fenetre-evenement")).toBeNull();
  });

  it("Retour ferme aussi l'autre fenêtre gérée par la même entrée", () => {
    const { getByText, queryByText } = render(<Fenetres />);
    act(() => getByText("ouvrir-menu").click());
    retour();
    expect(queryByText("fenetre-menu")).toBeNull();
  });

  it("une fermeture par l'interface dépile l'entrée d'historique", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    const { getByText } = render(<Fenetres />);
    act(() => getByText("ouvrir-evenement").click());
    expect(back).not.toHaveBeenCalled();

    act(() => getByText("fermer-evenement").click());

    expect(back).toHaveBeenCalledTimes(1);
  });

  it("ne réagit pas à un Retour quand aucune fenêtre n'est ouverte", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<Fenetres />);
    retour();
    expect(back).not.toHaveBeenCalled();
  });

  it("page quittée avec un formulaire ouvert : ne rappelle pas l'ancienne page", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    const { getByText, unmount } = render(<Fenetres />);
    act(() => getByText("ouvrir-evenement").click());

    // Onglet de la barre du bas : le routeur pousse sa propre entrée, puis la
    // page quittée nettoie ses effets.
    window.history.pushState({ __NA: true }, "", "/notes");
    unmount();

    expect(back).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });

  it("refermer la première de deux fenêtres garde la seconde ouverte", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    function Deux() {
      const [a, setA] = useState(true);
      const [b, setB] = useState(false);
      useBackClose(a, () => setA(false));
      useBackClose(b, () => setB(false));
      return (
        <div>
          <button onClick={() => setB(true)}>ouvrir-b</button>
          <button onClick={() => setA(false)}>fermer-a</button>
          <button onClick={() => setB(false)}>fermer-b</button>
          {b && <p>fenetre-b</p>}
        </div>
      );
    }
    const { getByText, queryByText } = render(<Deux />);
    act(() => getByText("ouvrir-b").click());

    // L'entrée courante est celle de B : reculer maintenant fermerait B.
    act(() => getByText("fermer-a").click());
    expect(back).not.toHaveBeenCalled();
    expect(queryByText("fenetre-b")).not.toBeNull();

    // B refermée à son tour : les deux entrées partent.
    act(() => getByText("fermer-b").click());
    expect(back).toHaveBeenCalledTimes(2);
  });
});
