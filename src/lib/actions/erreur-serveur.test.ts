import { afterEach, describe, expect, it, vi } from "vitest";
import { failServeur } from "./erreur-serveur";

describe("failServeur", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renvoie le message générique et journalise le détail côté serveur", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = failServeur("ctx", { message: 'duplicate key value violates "x_pkey"', code: "23505" }, "Impossible. Réessaie.");
    expect(res).toEqual({ ok: false, error: "Impossible. Réessaie." });
    expect(JSON.stringify(res)).not.toContain("duplicate");
    expect(log).toHaveBeenCalledWith('[ctx] 23505 : duplicate key value violates "x_pkey"');
  });
});
