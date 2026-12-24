// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { telechargerDepuisStockage } from "./telecharger";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://projet.supabase.co"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("telechargerDepuisStockage", () => {
  it("télécharge depuis le stockage de l'app, sans suivre de redirection", async () => {
    const reponse = new Response("ok");
    const fetchMock = vi.fn().mockResolvedValue(reponse);
    vi.stubGlobal("fetch", fetchMock);
    const url = "https://projet.supabase.co/storage/v1/object/public/b/a.pdf";
    expect(await telechargerDepuisStockage(url, 1000)).toBe(reponse);
    expect(fetchMock).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: "error" }));
  });

  it.each(["http://169.254.169.254/x", "https://projet.supabase.co.ailleurs.test/a.pdf", "file:///etc/hosts", ""])(
    "refuse %s sans aucun appel réseau",
    async (url) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      await expect(telechargerDepuisStockage(url, 1000)).rejects.toThrow("hors du stockage");
      expect(fetchMock).not.toHaveBeenCalled();
    }
  );
});
