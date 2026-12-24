import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getToasts } from "@/components/toast/toast-store";
import { AddPhotoButton } from "./AddPhotoButton";

const { ajouterLienVideo, uploadCollectionPhotos, compresserImages } = vi.hoisted(() => ({
  ajouterLienVideo: vi.fn(),
  uploadCollectionPhotos: vi.fn(),
  compresserImages: vi.fn(),
}));

vi.mock("@/app/actions/collections", () => ({ ajouterLienVideo, uploadCollectionPhotos }));
vi.mock("@/lib/images/compression", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/images/compression")>()),
  compresserImages,
}));

function rendre() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddPhotoButton collectionId="col-1" />
    </QueryClientProvider>
  );
}

describe("AddPhotoButton - erreurs d'ajout", () => {
  it("l'erreur du lien vidéo remplace une erreur de photo périmée", async () => {
    compresserImages.mockImplementationOnce(async (f: File[]) => f);
    uploadCollectionPhotos.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    ajouterLienVideo.mockResolvedValueOnce({ ok: false, error: "Lien TikTok ou YouTube invalide" });
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    const fichier = new File(["x"], "a.jpg", { type: "image/jpeg" });
    await user.upload(screen.getByLabelText("Galerie"), fichier);
    expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion");

    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    await user.type(screen.getByLabelText("Lien TikTok ou YouTube"), "https://exemple.test/x");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    const alerte = await screen.findByText("Lien TikTok ou YouTube invalide");
    expect(alerte).toBeInTheDocument();
    expect(screen.queryByText(/Pas de connexion/)).not.toBeInTheDocument();
  });

  it("une exception de l'action (message masqué en production) donne un message lisible, pas une erreur React", async () => {
    ajouterLienVideo.mockRejectedValueOnce(new Error("An error occurred in the Server Components render."));
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    await user.type(screen.getByLabelText("Lien TikTok ou YouTube"), "https://exemple.test/x");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    expect(await screen.findByText("Erreur lors de l'ajout.")).toBeInTheDocument();
    expect(screen.queryByText(/Server Components render/)).not.toBeInTheDocument();
  });

  it("un texte qui n'est pas une URL part au serveur au lieu de la bulle native en anglais", async () => {
    ajouterLienVideo.mockResolvedValueOnce({ ok: false, error: "Lien TikTok ou YouTube invalide" });
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    await user.type(screen.getByLabelText("Lien TikTok ou YouTube"), "pas un lien");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));

    expect(ajouterLienVideo).toHaveBeenCalledWith("col-1", "pas un lien");
    expect(await screen.findByText("Lien TikTok ou YouTube invalide")).toBeInTheDocument();
  });

  it("« Annuler » referme le champ du lien vidéo sans rien envoyer et le vide", async () => {
    ajouterLienVideo.mockClear();
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    await user.type(screen.getByLabelText("Lien TikTok ou YouTube"), "https://exemple.test/x");
    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.queryByLabelText("Lien TikTok ou YouTube")).not.toBeInTheDocument();
    expect(ajouterLienVideo).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    expect(screen.getByLabelText("Lien TikTok ou YouTube")).toHaveValue("");
  });

  it("les champs fichier restent atteignables au clavier", () => {
    rendre();
    expect(screen.getByLabelText("Galerie")).not.toHaveClass("hidden");
    expect(screen.getByRole("button", { name: "Lien vidéo" })).toHaveAttribute("aria-expanded", "false");
  });
});

describe("AddPhotoButton - envoi de photos interrompu", () => {
  beforeEach(() => {
    uploadCollectionPhotos.mockReset();
    compresserImages.mockReset().mockImplementation(async (f: File[]) => f);
  });
  const photo = (nom: string) => new File([nom], nom, { type: "image/jpeg" });
  const idsEnvoyes = (appel: number) => (uploadCollectionPhotos.mock.calls[appel][1] as FormData).getAll("ids");

  it("garde les photos non envoyées et les renvoie sous les mêmes identifiants", async () => {
    uploadCollectionPhotos.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ ok: true, data: [] });
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    await user.upload(screen.getByLabelText("Galerie"), [photo("a.jpg"), photo("b.jpg")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion : 2 photos n'ont pas été envoyées.");

    await user.click(screen.getByRole("button", { name: "Réessayer l'envoi (2)" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Réessayer/ })).not.toBeInTheDocument();
    expect(idsEnvoyes(1)).toEqual(idsEnvoyes(0));
  });

  it("ne garde que la photo refusée, et « Abandonner » l'oublie", async () => {
    uploadCollectionPhotos.mockImplementationOnce(async (_c: string, f: FormData) => ({ ok: true, data: [f.getAll("ids")[1]] }));
    const user = userEvent.setup({ applyAccept: false });
    rendre();

    await user.upload(screen.getByLabelText("Galerie"), [photo("a.jpg"), photo("b.heic")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("1 photo n'a pas été envoyée.");
    await user.click(screen.getByRole("button", { name: "Abandonner" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Réessayer/ })).not.toBeInTheDocument();
  });

  it("écran quitté pendant l'envoi : l'échec passe par un message en bas de l'écran", async () => {
    let echouer!: (e: Error) => void;
    uploadCollectionPhotos.mockReturnValueOnce(new Promise((_, rejeter) => (echouer = rejeter)));
    const user = userEvent.setup({ applyAccept: false });
    rendre();
    await user.upload(screen.getByLabelText("Galerie"), photo("a.jpg"));
    await waitFor(() => expect(uploadCollectionPhotos).toHaveBeenCalled());
    cleanup();
    echouer(new TypeError("Failed to fetch"));
    await waitFor(() => expect(getToasts().some((t) => t.text.includes("1 photo n'a pas été envoyée"))).toBe(true));
  });

  it("« Annuler » le lien vidéo rend le focus au bouton", async () => {
    const user = userEvent.setup();
    rendre();
    await user.click(screen.getByRole("button", { name: "Lien vidéo" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Lien vidéo" })).toHaveFocus();
  });
});

afterEach(cleanup);
