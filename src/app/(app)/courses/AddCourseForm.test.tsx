import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ajouterArticlesCourses } from "@/app/actions/courses";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { enqueueAction } from "@/lib/offline/queue";
import { AddCourseForm } from "./AddCourseForm";

vi.mock("@/app/actions/courses", () => ({ ajouterArticlesCourses: vi.fn() }));
vi.mock("@/lib/courses/attente", () => ({ lireCourses: vi.fn(async () => []) }));
vi.mock("@/lib/offline/queue", () => ({ enqueueAction: vi.fn(async () => {}) }));

beforeEach(() => {
  vi.clearAllMocks();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddCourseForm />
    </QueryClientProvider>
  );
});
afterEach(() => {
  cleanup();
  for (const t of [...getToasts()]) dismissToast(t.id);
});

const champ = () => screen.getByRole<HTMLInputElement>("combobox");
function envoyer(texte: string) {
  fireEvent.change(champ(), { target: { value: texte } });
  fireEvent.submit(champ().closest("form")!);
}

describe("AddCourseForm : échec d'un ajout", () => {
  it("rend la saisie qui a échoué, pas la dernière envoyée, sans écraser la frappe en cours", async () => {
    let echouer: (e: Error) => void = () => {};
    vi.mocked(ajouterArticlesCourses)
      .mockImplementationOnce(() => new Promise((_ok, ko) => (echouer = ko)))
      .mockResolvedValue({} as never);
    envoyer("Lait, œufs");
    await waitFor(() => expect(ajouterArticlesCourses).toHaveBeenCalledTimes(1));
    envoyer("Pain");
    fireEvent.change(champ(), { target: { value: "Far" } });
    await act(async () => echouer(new Error("refus serveur")));
    await waitFor(() => expect(champ().value).toBe("Lait, œufs, Far"));
    expect(getToasts().some((t) => t.text === "Impossible d'ajouter « Lait », « œufs ».")).toBe(true);
  });

  it("met l'ajout en file quand l'hébergeur répond autre chose qu'un résultat (portail captif, déploiement)", async () => {
    vi.mocked(ajouterArticlesCourses).mockRejectedValue(
      new Error("An unexpected response was received from the server.")
    );
    envoyer("Lait");
    await waitFor(() => expect(enqueueAction).toHaveBeenCalledWith("courses", "ajouterArticlesCourses", [["Lait"]]));
    expect(champ().value).toBe("");
  });
});

describe("AddCourseForm : accessibilité", () => {
  it("la zone d'annonce existe avant le premier message", async () => {
    vi.mocked(ajouterArticlesCourses).mockResolvedValue({} as never);
    const zone = screen.getByRole("status");
    expect(zone.textContent).toBe("");
    envoyer("Lait");
    await waitFor(() => expect(zone.textContent).toBe("« Lait » ajouté"));
  });

  it("relie l'erreur au champ", () => {
    envoyer("   ");
    expect(champ()).toHaveAttribute("aria-invalid", "true");
    expect(champ()).toHaveAccessibleDescription("Le libellé est requis.");
  });
});
