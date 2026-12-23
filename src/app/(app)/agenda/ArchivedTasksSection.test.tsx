import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TacheAvecRelations } from "@/app/actions/taches";
import { ArchivedTasksSection } from "./ArchivedTasksSection";

vi.mock("../taches/TaskCard", () => ({
  TaskCard: ({ tache }: { tache: TacheAvecRelations }) => <li data-testid="carte">{tache.id}</li>,
}));

afterEach(cleanup);

const taches = Array.from({ length: 45 }, (_, i) => ({ id: `t${i}`, fait: true }) as unknown as TacheAvecRelations);

describe("ArchivedTasksSection", () => {
  it("n'affiche que 20 tâches puis « Voir plus », dans l'ordre reçu", () => {
    render(<ArchivedTasksSection taches={taches} listes={[]} tags={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Tâches terminées \(45\)/ }));
    expect(screen.getAllByTestId("carte")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: /Voir plus \(25 restantes\)/ }));
    const cartes = screen.getAllByTestId("carte").map((c) => c.textContent);
    expect(cartes).toHaveLength(40);
    expect(cartes[0]).toBe("t0");
    expect(cartes[39]).toBe("t39");
  });

  it("garde visible la tâche ciblée même au-delà de la 20e", () => {
    render(<ArchivedTasksSection taches={taches} listes={[]} tags={[]} tacheEnSurbrillanceId="t30" />);
    expect(screen.getAllByTestId("carte")).toHaveLength(31);
  });

  it("s'ouvre sur une tâche ciblée après l'affichage, et le reste une fois la surbrillance éteinte", () => {
    const { rerender } = render(<ArchivedTasksSection taches={taches} listes={[]} tags={[]} />);
    expect(screen.queryAllByTestId("carte")).toHaveLength(0);
    rerender(<ArchivedTasksSection taches={taches} listes={[]} tags={[]} tacheEnSurbrillanceId="t30" />);
    expect(screen.getAllByTestId("carte")).toHaveLength(31);
    rerender(<ArchivedTasksSection taches={taches} listes={[]} tags={[]} />);
    expect(screen.getAllByTestId("carte")).toHaveLength(31);
  });
});
