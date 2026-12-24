import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { SaisieClavier } from "./SaisieClavier";
import { oublierBrouillons } from "./brouillonClavier";

const zone = () => screen.getByLabelText("Ce que tu as en tête") as HTMLTextAreaElement;

afterEach(() => {
  cleanup();
  oublierBrouillons();
});

describe("SaisieClavier : le brouillon survit à un démontage", () => {
  it("retrouve le texte tapé après la bascule Stylo/Clavier (démontage puis remontage)", () => {
    const { unmount } = render(<SaisieClavier jour="2026-11-12" onAjouter={vi.fn()} />);
    fireEvent.change(zone(), { target: { value: "Idée à ne pas perdre" } });
    unmount();

    render(<SaisieClavier jour="2026-11-12" onAjouter={vi.fn()} />);
    expect(zone().value).toBe("Idée à ne pas perdre");
  });

  it("ne mélange pas les brouillons de deux jours", () => {
    const { unmount } = render(<SaisieClavier jour="2026-11-12" onAjouter={vi.fn()} />);
    fireEvent.change(zone(), { target: { value: "texte du 12" } });
    unmount();

    render(<SaisieClavier jour="2026-11-11" onAjouter={vi.fn()} />);
    expect(zone().value).toBe("");
    // Écrire un autre jour ne détruit pas la note en attente (minuit passé), et le chemin est indiqué.
    fireEvent.change(zone(), { target: { value: "texte du 11" } });
    expect(screen.getByRole("link", { name: "La reprendre" })).toHaveAttribute("href", "/journal/2026-11-12");
    cleanup();
    render(<SaisieClavier jour="2026-11-12" onAjouter={vi.fn()} />);
    expect(zone().value).toBe("texte du 12");
  });

  it("garde ce qui est tapé pendant l'envoi de la note", async () => {
    let finir: (v: boolean) => void = () => undefined;
    const onAjouter = vi.fn(() => new Promise<boolean>((r) => (finir = r)));
    render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    fireEvent.change(zone(), { target: { value: "Première idée" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    fireEvent.change(zone(), { target: { value: "Première idée\nDeuxième idée" } });
    finir(true);
    await waitFor(() => expect(zone().value).toBe("Deuxième idée"));
  });

  it("vide le brouillon une fois la note ajoutée", async () => {
    const onAjouter = vi.fn().mockResolvedValue(true);
    const { unmount } = render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    fireEvent.change(zone(), { target: { value: "Note" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(zone().value).toBe(""));
    unmount();

    render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    expect(zone().value).toBe("");
  });

  it("rend le focus au champ une fois la note ajoutée (le bouton se désactive)", async () => {
    const onAjouter = vi.fn().mockResolvedValue(true);
    render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    fireEvent.change(zone(), { target: { value: "Note" } });
    const bouton = screen.getByRole("button", { name: "Ajouter" });
    bouton.focus();
    fireEvent.click(bouton);
    await waitFor(() => expect(zone()).toHaveFocus());
    expect(bouton).toBeDisabled();
  });

  it("garde le brouillon quand l'ajout échoue", async () => {
    const onAjouter = vi.fn().mockResolvedValue(false);
    const { unmount } = render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    fireEvent.change(zone(), { target: { value: "Note" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(onAjouter).toHaveBeenCalled());
    unmount();

    render(<SaisieClavier jour="2026-11-12" onAjouter={onAjouter} />);
    expect(zone().value).toBe("Note");
  });

  it("ne persiste rien dans le stockage du navigateur (texte intime, protégé par le verrou)", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<SaisieClavier jour="2026-11-12" onAjouter={vi.fn()} />);
    fireEvent.change(zone(), { target: { value: "secret" } });
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});
