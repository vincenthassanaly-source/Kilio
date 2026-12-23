import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BriefingRow } from "./BriefingRow";
import { NettoyageAutoRow } from "./NettoyageAutoRow";
import { VidageRow } from "./VidageRow";
import { updateReglagesBriefing } from "@/app/actions/briefing";
import { updateReglagesNettoyage } from "@/app/actions/nettoyage";
import { updateReglagesVidage } from "@/app/actions/vidage";

vi.mock("@/app/actions/briefing", () => ({ updateReglagesBriefing: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/app/actions/vidage", () => ({ updateReglagesVidage: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/app/actions/nettoyage", () => ({ updateReglagesNettoyage: vi.fn(async () => ({ ok: true })) }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const saisir = (libelle: string, value: string) => fireEvent.change(screen.getByLabelText(libelle), { target: { value } });

describe("heure de rappel sans sortie du champ", () => {
  it("s'enregistre après une courte pause", async () => {
    render(<BriefingRow reglages={{ actif: true, heure: "07:30:00" }} />);
    saisir("Heure d'envoi", "08:15");
    expect(updateReglagesBriefing).not.toHaveBeenCalled();
    await act(async () => void vi.advanceTimersByTime(1500));
    expect(updateReglagesBriefing).toHaveBeenCalledExactlyOnceWith(true, "08:15");
  });

  it("s'enregistre quand on quitte l'écran aussitôt", async () => {
    const { unmount } = render(<VidageRow reglages={{ vidage_actif: true, vidage_heure: "21:00:00" }} />);
    saisir("Heure du rappel", "22:10");
    await act(async () => unmount());
    expect(updateReglagesVidage).toHaveBeenCalledExactlyOnceWith(true, "22:10");
  });

  it("couper l'interrupteur enregistre l'heure affichée, une seule fois", async () => {
    render(<BriefingRow reglages={{ actif: true, heure: "07:30:00" }} />);
    saisir("Heure d'envoi", "08:15");
    fireEvent.click(screen.getByRole("switch"));
    await act(async () => void vi.advanceTimersByTime(1500));
    expect(updateReglagesBriefing).toHaveBeenCalledExactlyOnceWith(false, "08:15");
  });

  it("une heure effacée n'empêche pas de couper le rappel", async () => {
    render(<VidageRow reglages={{ vidage_actif: true, vidage_heure: "21:00:00" }} />);
    saisir("Heure du rappel", "");
    await act(async () => void fireEvent.click(screen.getByRole("switch")));
    expect(updateReglagesVidage).toHaveBeenCalledExactlyOnceWith(false, "21:00");
  });
});

describe("NettoyageAutoRow", () => {
  const reglages = { id: 1, actif: false, delai_jours: 30, derniere_execution: "2026-12-22T23:30:00Z", updated_at: "" };

  it("date le dernier nettoyage à l'heure de Paris, comme le serveur", () => {
    render(<NettoyageAutoRow reglages={reglages} />);
    expect(screen.getByText(/Dernier nettoyage/).textContent).toContain("23 déc. 2026");
  });

  it("un double tap sur « Activer » n'enregistre qu'une fois et ne recule pas dans l'historique", async () => {
    const reculer = vi.spyOn(history, "back").mockImplementation(() => {});
    render(<NettoyageAutoRow reglages={reglages} />);
    fireEvent.click(screen.getByRole("switch"));
    const activer = screen.getByRole("button", { name: "Activer le nettoyage" });
    await act(async () => void fireEvent.click(activer));
    await act(async () => void fireEvent.click(activer));
    expect(updateReglagesNettoyage).toHaveBeenCalledTimes(1);
    expect(reculer.mock.calls.length).toBeLessThanOrEqual(1);
    reculer.mockRestore();
  });

  it("refuse un délai démesuré en le disant", async () => {
    render(<NettoyageAutoRow reglages={{ ...reglages, actif: true }} />);
    const champ = screen.getByLabelText(/Supprimer les items/);
    fireEvent.change(champ, { target: { value: "99999999999" } });
    await act(async () => void fireEvent.blur(champ));
    expect(updateReglagesNettoyage).not.toHaveBeenCalled();
    expect((champ as HTMLInputElement).value).toBe("30");
    expect(screen.getByRole("alert").textContent).toContain("3650");
  });
});
