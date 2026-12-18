import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { startOfToday } from "date-fns";
import { toISODate } from "@/lib/date/iso";
import type { Evenement } from "@/app/actions/evenements";
import type { TacheAvecRelations } from "@/app/actions/taches";
import { DayView } from "./DayView";

vi.mock("../taches/TaskCard", () => ({ TaskCard: () => null }));

afterEach(cleanup);

const aujourdhui = toISODate(startOfToday());

const evenementTot = {
  id: "e1",
  titre: "Vol",
  date: aujourdhui,
  heure: "05:30:00",
  heure_fin: "06:30:00",
  toute_la_journee: false,
} as unknown as Evenement;

const tacheTot = {
  id: "t1",
  titre: "Réveil",
  echeance: aujourdhui,
  heure: "05:00:00",
  heure_fin: null,
  fait: false,
  priorite: "aucune",
} as unknown as TacheAvecRelations;

const tacheSansHeure = { ...tacheTot, id: "t2", titre: "Pain", heure: null } as unknown as TacheAvecRelations;

function rendre() {
  render(
    <DayView
      taches={[tacheTot, tacheSansHeure]}
      listes={[]}
      tags={[]}
      creneaux={[]}
      exceptions={[]}
      evenements={[evenementTot]}
      selectedDate={startOfToday()}
      onChangeDate={() => {}}
      onSelectTache={() => {}}
    />
  );
}

describe("DayView : puces au-dessus de la grille", () => {
  it("leur nom accessible commence par le texte visible (WCAG 2.5.3)", () => {
    rendre();
    expect(screen.getByRole("button", { name: /^05:30 Vol, événement avant le début de la grille/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^05:00 Réveil, tâche avant le début de la grille/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Pain, tâche sans heure/ })).toBeTruthy();
  });
});
