import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const jour = vi.hoisted(() => ({ valeur: "2026-12-23" }));
vi.mock("@/lib/date/recurrence", () => ({ aujourdhuiISO: () => jour.valeur }));

import { TacheEcheanceField } from "./TacheEcheanceField";

afterEach(cleanup);

const champ = () => screen.getByLabelText("Échéance (optionnel)") as HTMLInputElement;

describe("TacheEcheanceField", () => {
  it("le raccourci choisi remplit la date et se voit", () => {
    jour.valeur = "2026-12-23"; // mercredi
    render(<TacheEcheanceField uid="u" defaultValue="" />);
    const demain = screen.getByRole("button", { name: "Définir l'échéance à demain" });
    expect(demain.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(demain);
    expect(champ().value).toBe("2026-12-24");
    expect(demain.getAttribute("aria-pressed")).toBe("true");
    // Une date saisie à la main libère le raccourci.
    fireEvent.change(champ(), { target: { value: "2027-01-15" } });
    expect(demain.getAttribute("aria-pressed")).toBe("false");
  });

  it.each([
    ["2026-12-23", /^Ce week-end/, "2026-12-26"],
    ["2026-12-26", /^Week-end prochain/, "2027-01-02"],
    ["2026-12-27", /^Week-end prochain/, "2027-01-02"],
  ])("le %s, le raccourci du week-end annonce la bonne date", (aujourdhui, nom, attendu) => {
    jour.valeur = aujourdhui;
    render(<TacheEcheanceField uid="u" defaultValue="" />);
    fireEvent.click(screen.getByRole("button", { name: nom }));
    expect(champ().value).toBe(attendu);
  });
});
