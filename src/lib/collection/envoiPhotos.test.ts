import { describe, expect, it, vi } from "vitest";
import { envoyerPhotos, messageEnvoi, type PhotoAEnvoyer } from "./envoiPhotos";

const Mo = 1024 * 1024;
/** Trois photos de 2 Mo : un lot par photo (plafond de 3,6 Mo par requête). */
const photos: PhotoAEnvoyer[] = ["1", "2", "3"].map((id) => ({
  id,
  fichier: new File([new Uint8Array(2 * Mo)], `${id}.jpg`, { type: "image/jpeg" }),
}));

describe("envoyerPhotos", () => {
  it("s'arrête au premier lot qui échoue et rend tout ce qui n'est pas passé", async () => {
    const envoyer = vi.fn().mockResolvedValueOnce({ ok: true, data: [] }).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const bilan = await envoyerPhotos(photos, envoyer);
    expect(envoyer).toHaveBeenCalledTimes(2);
    expect(bilan).toMatchObject({ envoyees: 1, arret: { horsLigne: true } });
    expect(bilan.restantes.map((p) => p.id)).toEqual(["2", "3"]);
  });

  it("continue après une photo refusée et ne rend qu'elle", async () => {
    const envoyer = vi.fn(async (f: FormData) => ({ ok: true as const, data: f.getAll("ids").filter((id) => id === "1") as string[] }));
    const bilan = await envoyerPhotos(photos, envoyer);
    expect(envoyer).toHaveBeenCalledTimes(3);
    expect(bilan).toMatchObject({ envoyees: 2, arret: null });
    expect(bilan.restantes.map((p) => p.id)).toEqual(["1"]);
  });
});

describe("messageEnvoi", () => {
  it("ne dit rien quand tout est passé", () => {
    expect(messageEnvoi({ restantes: [], arret: null })).toBeNull();
  });

  it("compte les photos restantes et donne la raison", () => {
    expect(messageEnvoi({ restantes: photos, arret: { horsLigne: false, message: "Cette collection n'existe plus." } })).toBe(
      "3 photos n'ont pas été envoyées. Cette collection n'existe plus."
    );
    expect(messageEnvoi({ restantes: [], arret: null }, { tropLourdes: 1, illisibles: 2 })).toBe(
      "1 photo trop lourde, même compressée. 2 photos illisibles sur le téléphone : choisis-les de nouveau."
    );
  });
});
