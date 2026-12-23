import { describe, expect, it } from "vitest";
import { lireAffichable } from "./lireAffichable";

describe("lireAffichable", () => {
  it("rend les données et garde le message rédigé par le serveur", async () => {
    expect(await lireAffichable(Promise.resolve({ ok: true, data: 3 }))).toBe(3);
    await expect(lireAffichable(Promise.resolve({ ok: false, error: "Introuvable sur TMDB." }))).rejects.toThrow("Introuvable sur TMDB.");
  });

  it("ne laisse jamais passer un message technique", async () => {
    await expect(lireAffichable(Promise.reject(new TypeError("Failed to fetch")))).rejects.toThrow("Pas de connexion. Réessaie une fois en ligne.");
    await expect(lireAffichable(Promise.reject(new Error("An unexpected response was received from the server.")))).rejects.toThrow("Le chargement a échoué.");
  });
});
