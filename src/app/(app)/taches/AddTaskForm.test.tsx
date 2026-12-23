import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Tables } from "@/lib/supabase/types";
import { AddTaskForm } from "./AddTaskForm";

vi.mock("@/app/actions/taches", () => ({ createTache: vi.fn(), updateTache: vi.fn() }));
// La file hors ligne importe toutes les actions : seul le test d'erreur réseau nous intéresse.
vi.mock("@/lib/offline/queue", () => ({
  isNetworkError: (err: unknown) => err instanceof TypeError && /fetch/i.test(err.message),
}));
// eslint-disable-next-line @next/next/no-img-element -- doublure de test de next/image (src blob:)
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));

import { createTache, updateTache } from "@/app/actions/taches";
import { makeTache } from "@/test/fixtures";

const listes = [
  { id: "l1", nom: "Perso", couleur: null },
  { id: "l2", nom: "Travail", couleur: "#123456" },
] as Tables<"listes_taches">[];
const tags = [{ id: "g1", nom: "maison" }] as Tables<"tags">[];

// jsdom n'a ni DataTransfer ni `input.files` modifiable : doublures minimales.
const fichiersParInput = new WeakMap<HTMLInputElement, File[]>();
class FakeDataTransfer {
  private liste: File[] = [];
  items = { add: (f: File) => void this.liste.push(f) };
  get files() {
    return this.liste;
  }
}
const descriptorFiles = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "files")!;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("DataTransfer", FakeDataTransfer);
  Object.defineProperty(HTMLInputElement.prototype, "files", {
    configurable: true,
    get() {
      return fichiersParInput.get(this) ?? descriptorFiles.get!.call(this);
    },
    set(v: File[]) {
      fichiersParInput.set(this, v);
    },
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(HTMLInputElement.prototype, "files", descriptorFiles);
});

function dernierFormData(): FormData {
  return vi.mocked(createTache).mock.calls[0][1] as FormData;
}

describe("AddTaskForm : création", () => {
  it("envoie le titre, la première liste par défaut, et appelle onDone", async () => {
    vi.mocked(createTache).mockResolvedValue({ error: null, id: "new" });
    const onDone = vi.fn();
    render(<AddTaskForm listes={listes} tags={tags} onDone={onDone} />);
    const titre = screen.getByLabelText("Titre");
    expect(document.activeElement).toBe(titre);
    await userEvent.type(titre, "Payer le loyer");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith("new", undefined));
    const fd = dernierFormData();
    expect(fd.get("titre")).toBe("Payer le loyer");
    expect(fd.get("liste_id")).toBe("l1");
    expect(fd.get("priorite")).toBe("aucune");
  });

  it("envoie avec la touche Entrée", async () => {
    vi.mocked(createTache).mockResolvedValue({ error: null, id: "x" });
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.type(screen.getByLabelText("Titre"), "Appeler{Enter}");
    await waitFor(() => expect(createTache).toHaveBeenCalledTimes(1));
    expect(dernierFormData().get("titre")).toBe("Appeler");
  });

  it("refuse un titre vide sans appeler le serveur", async () => {
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Donne un titre à la tâche.");
    expect(createTache).not.toHaveBeenCalled();
  });

  it("garde la saisie et affiche l'erreur quand le serveur échoue (500)", async () => {
    vi.mocked(createTache).mockRejectedValue(new Error("boom"));
    const onDone = vi.fn();
    render(<AddTaskForm listes={listes} tags={tags} onDone={onDone} />);
    await userEvent.type(screen.getByLabelText("Titre"), "Garder moi");
    await userEvent.click(screen.getByRole("button", { name: "Travail" }));
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toMatch(/\S/);
    expect(onDone).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Titre") as HTMLTextAreaElement).value).toBe("Garder moi");
    expect(screen.getByRole("button", { name: "Travail" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("garde la saisie et annonce l'erreur renvoyée par le serveur", async () => {
    vi.mocked(createTache).mockResolvedValue({ error: "Titre trop long" });
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.type(screen.getByLabelText("Titre"), "abc");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Titre trop long");
    expect((screen.getByLabelText("Titre") as HTMLTextAreaElement).value).toBe("abc");
  });

  it("échec réseau : message de connexion, saisie conservée", async () => {
    vi.mocked(createTache).mockRejectedValue(new TypeError("Failed to fetch"));
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.type(screen.getByLabelText("Titre"), "abc");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Connexion impossible/);
    expect((screen.getByLabelText("Titre") as HTMLTextAreaElement).value).toBe("abc");
  });

  it("transmet échéance (raccourci), heure, rappel par défaut, récurrence, tags et durée", async () => {
    vi.mocked(createTache).mockResolvedValue({ error: null, id: "n" });
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.type(screen.getByLabelText("Titre"), "Tâche riche");
    await userEvent.click(screen.getByRole("button", { name: "Définir l'échéance à demain" }));
    const echeance = (screen.getByLabelText("Échéance (optionnel)") as HTMLInputElement).value;
    expect(echeance).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    await userEvent.type(screen.getByLabelText("Heure (optionnel)"), "09:30");
    expect((screen.getByLabelText("Rappel") as HTMLSelectElement).value).toBe("5");
    expect(screen.getByLabelText("Heure de fin (optionnel)")).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Récurrence (optionnel)"), "hebdomadaire");
    expect(screen.getByLabelText("Fin de la récurrence (optionnel)")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "#maison" }));
    await userEvent.click(screen.getByRole("button", { name: "Haute" }));
    await userEvent.selectOptions(screen.getByLabelText("Durée estimée"), "30");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(createTache).toHaveBeenCalled());
    const fd = dernierFormData();
    expect(fd.get("echeance")).toBe(echeance);
    expect(fd.get("heure")).toBe("09:30");
    expect(fd.get("rappel_minutes")).toBe("5");
    expect(fd.get("recurrence_frequence")).toBe("hebdomadaire");
    expect(fd.getAll("tag_ids")).toEqual(["g1"]);
    expect(fd.get("priorite")).toBe("haute");
    expect(fd.get("duree_minutes")).toBe("30");
  });

  it("« Toute la journée » masque l'heure et efface un rappel horaire", async () => {
    render(<AddTaskForm listes={listes} tags={tags} />);
    await userEvent.type(screen.getByLabelText("Heure (optionnel)"), "10:00");
    expect((screen.getByLabelText("Rappel") as HTMLSelectElement).value).toBe("5");
    await userEvent.click(screen.getByLabelText("Toute la journée"));
    expect(screen.queryByLabelText("Heure (optionnel)")).toBeNull();
    expect((screen.getByLabelText("Rappel") as HTMLSelectElement).value).toBe("");
    expect(screen.getByRole("option", { name: "La veille à 18h" })).toBeTruthy();
  });

  it("préremplit échéance, heure et liste par défaut", () => {
    render(
      <AddTaskForm listes={listes} tags={tags} defaultListeId="l2" defaultEcheance="2030-01-02" defaultHeure="14:15" />
    );
    expect((screen.getByLabelText("Échéance (optionnel)") as HTMLInputElement).value).toBe("2030-01-02");
    expect((screen.getByLabelText("Heure (optionnel)") as HTMLInputElement).value).toBe("14:15");
    expect(screen.getByRole("button", { name: "Travail" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector("details")?.open).toBe(true);
  });

  it("préremplit les fichiers initiaux (vignette + champ fichier) et permet de les retirer", async () => {
    vi.mocked(createTache).mockResolvedValue({ error: null, id: "n" });
    const file = new File(["x"], "capture.png", { type: "image/png" });
    render(<AddTaskForm listes={listes} tags={tags} initialFiles={[file]} initial={{ titre: "Depuis partage" }} />);
    const input = screen.getByLabelText("Ajouter des images") as HTMLInputElement;
    await waitFor(() => expect(input.files?.length).toBe(1));
    expect(screen.getByRole("button", { name: "Retirer cette image de la sélection" })).toBeTruthy();
    expect((screen.getByLabelText("Titre") as HTMLTextAreaElement).value).toBe("Depuis partage");

    await userEvent.click(screen.getByRole("button", { name: "Retirer cette image de la sélection" }));
    expect(screen.queryByRole("button", { name: "Retirer cette image de la sélection" })).toBeNull();
    expect(input.files?.length).toBe(0);
  });

  it("une seconde sélection de photos s'ajoute à la première", async () => {
    render(<AddTaskForm listes={listes} tags={tags} />);
    const champ = screen.getByLabelText("Ajouter des images") as HTMLInputElement;
    const choisir = (nom: string) => {
      Object.defineProperty(champ, "files", { configurable: true, writable: true, value: [new File(["x"], nom, { type: "image/png" })] });
      fireEvent.change(champ);
    };
    choisir("un.png");
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Retirer cette image/ })).toHaveLength(1));
    choisir("deux.png");
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Retirer cette image/ })).toHaveLength(2));
    expect(Array.from(champ.files!).map((f) => f.name)).toEqual(["un.png", "deux.png"]);
  });

  it("un titre de liste très long ne force pas la largeur du formulaire", () => {
    render(<AddTaskForm listes={[{ ...listes[0], nom: "x".repeat(80) }]} tags={tags} />);
    const bouton = screen.getByRole("button", { name: "x".repeat(80) });
    expect(bouton.className).toContain("max-w-full");
    expect(bouton.className).not.toContain("whitespace-nowrap");
  });

  it("refuse une sélection d'images trop volumineuse", async () => {
    render(<AddTaskForm listes={listes} tags={tags} />);
    const gros = new File([new Uint8Array(4 * 1024 * 1024)], "gros.png", { type: "image/png" });
    const input = screen.getByLabelText("Ajouter des images") as HTMLInputElement;
    // Propriété d'instance modifiable : le composant restaure la sélection précédente dessus.
    Object.defineProperty(input, "files", { configurable: true, writable: true, value: [gros] });
    fireEvent.change(input);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Image trop volumineuse/);
  });
});

describe("AddTaskForm : édition", () => {
  it("préremplit la tâche, envoie via updateTache et masque l'envoi de création", async () => {
    vi.mocked(updateTache).mockResolvedValue({ error: null, id: "t1" });
    const tache = makeTache({
      id: "t1",
      titre: "Existante",
      liste_id: "l2",
      priorite: "moyenne",
      duree_minutes: 45,
      images: [{ id: "im1", url: "https://x/y.png" } as never],
    });
    const onDone = vi.fn();
    render(<AddTaskForm tache={tache} listes={listes} tags={tags} onDone={onDone} />);
    expect((screen.getByLabelText("Titre") as HTMLTextAreaElement).value).toBe("Existante");
    expect(screen.getByRole("button", { name: "Travail" }).getAttribute("aria-pressed")).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Supprimer cette image" }));
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const fd = vi.mocked(updateTache).mock.calls[0][1] as FormData;
    expect(fd.get("id")).toBe("t1");
    expect(fd.getAll("delete_image_ids")).toEqual(["im1"]);
    expect(fd.get("duree_initiale")).toBe("45");
    expect(createTache).not.toHaveBeenCalled();
  });
});
