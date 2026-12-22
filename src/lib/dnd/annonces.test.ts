import { describe, expect, it } from "vitest";
import { annoncesDnd } from "./annonces";

describe("annoncesDnd", () => {
  it("annonce en français, par titre et par place", () => {
    const { announcements } = annoncesDnd(["a", "b", "c"], (id) => `Tâche ${id}`);
    const active = { id: "a" } as never;
    const over = { id: "c" } as never;
    expect(announcements!.onDragStart({ active })).toBe("« Tâche a » saisie, place 1 sur 3.");
    expect(announcements!.onDragOver({ active, over })).toBe("Déplacée, place 3 sur 3.");
    expect(announcements!.onDragEnd({ active, over })).toBe("« Tâche a » déposée, place 3 sur 3.");
    expect(announcements!.onDragCancel({ active, over: null })).toBe("Déplacement annulé, « Tâche a » n'a pas bougé.");
  });
});
