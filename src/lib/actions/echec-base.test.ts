import { describe, expect, it, vi } from "vitest";
import { echecBase } from "./echec-base";

describe("echecBase", () => {
  it("n'expose jamais le message Postgres et le journalise", () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const resultat = echecBase("test", { message: 'null value in column "x" of relation "y"' });
    expect(resultat).toEqual({ ok: false, error: "L'enregistrement a échoué. Réessaie." });
    expect(journal).toHaveBeenCalledWith("test:", 'null value in column "x" of relation "y"');
    journal.mockRestore();
  });
});
