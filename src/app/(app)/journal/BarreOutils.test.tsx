import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BarreOutils, epaisseurSuivante } from "./BarreOutils";

function rendre(surcharges: Partial<React.ComponentProps<typeof BarreOutils>> = {}) {
  const props = {
    outil: "stylo" as const,
    onOutil: vi.fn(),
    epaisseur: 2 as const,
    onEpaisseur: vi.fn(),
    peutAnnuler: true,
    peutRetablir: false,
    onAnnuler: vi.fn(),
    onRetablir: vi.fn(),
    peutTranscrire: true,
    enTranscription: false,
    onTranscrire: vi.fn(),
    ...surcharges,
  };
  render(<BarreOutils {...props} />);
  return props;
}

describe("BarreOutils", () => {
  afterEach(cleanup);

  it("signale l'outil et l'épaisseur actifs", () => {
    rendre({ outil: "gomme", epaisseur: 3 });
    expect(screen.getByRole("button", { name: "Gomme" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Stylo" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Épaisseur : trait épais" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gomme" })).toHaveClass("bg-kcal-soft", "text-kcal");
  });

  it("change d'outil et fait défiler les épaisseurs (fin → moyen → épais → fin)", async () => {
    const props = rendre();
    await userEvent.click(screen.getByRole("button", { name: "Gomme" }));
    await userEvent.click(screen.getByRole("button", { name: "Épaisseur : trait moyen" }));
    expect(props.onOutil).toHaveBeenCalledWith("gomme");
    expect(props.onEpaisseur).toHaveBeenCalledWith(3);
    expect(epaisseurSuivante(3)).toBe(1);
    expect(epaisseurSuivante(1)).toBe(2);
  });

  it("Transcrire est l'action verte, le mot visible", () => {
    rendre();
    const bouton = screen.getByRole("button", { name: "Transcrire" });
    expect(bouton).toHaveClass("bg-kcal", "text-on-kcal");
    expect(bouton.textContent).toBe("Transcrire");
  });

  it("désactive annuler / rétablir quand il n'y a rien à défaire", async () => {
    const props = rendre({ peutAnnuler: true, peutRetablir: false });
    expect(screen.getByRole("button", { name: "Rétablir" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(props.onAnnuler).toHaveBeenCalledTimes(1);
  });

  it("passe le focus à « Rétablir » quand « Annuler » se désactive après le clic", async () => {
    const props = {
      outil: "stylo" as const,
      onOutil: vi.fn(),
      epaisseur: 2 as const,
      onEpaisseur: vi.fn(),
      peutAnnuler: true,
      peutRetablir: false,
      onAnnuler: vi.fn(),
      onRetablir: vi.fn(),
      peutTranscrire: true,
      enTranscription: false,
      onTranscrire: vi.fn(),
    };
    const { rerender } = render(<BarreOutils {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    rerender(<BarreOutils {...props} peutAnnuler={false} peutRetablir />);
    expect(screen.getByRole("button", { name: "Rétablir" })).toHaveFocus();
  });

  it("lance la transcription depuis la barre", async () => {
    const props = rendre();
    await userEvent.click(screen.getByRole("button", { name: "Transcrire" }));
    expect(props.onTranscrire).toHaveBeenCalledTimes(1);
  });

  it("grise Transcrire sur une feuille vide", async () => {
    const props = rendre({ peutTranscrire: false });
    const bouton = screen.getByRole("button", { name: "Transcrire" });
    expect(bouton).toBeDisabled();
    await userEvent.click(bouton);
    expect(props.onTranscrire).not.toHaveBeenCalled();
  });

  it("empêche de relancer une transcription en cours et le dit", async () => {
    const props = rendre({ enTranscription: true });
    const bouton = screen.getByRole("button", { name: "Transcription en cours…" });
    expect(bouton).toBeDisabled();
    expect(bouton).toHaveAttribute("aria-busy", "true");
    await userEvent.click(bouton);
    expect(props.onTranscrire).not.toHaveBeenCalled();
  });
});
