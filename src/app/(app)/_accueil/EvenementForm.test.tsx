import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getToasts } from "@/components/toast/toast-store";
import { EvenementForm } from "./EvenementForm";

vi.mock("@/app/actions/evenements", () => ({
  createEvenement: vi.fn(),
  updateEvenement: vi.fn(),
}));

import { createEvenement, updateEvenement } from "@/app/actions/evenements";

afterEach(() => {
  cleanup();
});

describe("EvenementForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuse un titre vide sans appeler le serveur", async () => {
    const onSaved = vi.fn();
    render(<EvenementForm dateParDefaut="2026-10-04" onSaved={onSaved} />);

    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Le titre est requis.");
    expect(createEvenement).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("crée l'événement avec la date, l'heure et la durée saisies", async () => {
    vi.mocked(createEvenement).mockResolvedValue({ ok: true, data: { id: "e1" } });
    const onSaved = vi.fn();
    render(<EvenementForm dateParDefaut="2026-10-04" onSaved={onSaved} />);

    await userEvent.type(screen.getByLabelText("Titre"), "Dentiste");
    fireEvent.change(screen.getByLabelText("Heure"), { target: { value: "14:30" } });
    await userEvent.selectOptions(screen.getByLabelText("Durée"), "90");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() =>
      expect(createEvenement).toHaveBeenCalledWith({
        titre: "Dentiste",
        date: "2026-10-04",
        heure: "14:30",
        dureeMinutes: 90,
        toute_la_journee: false,
        rappelMinutes: null,
        recurrenceFrequence: null,
        recurrenceFin: null,
        notes: "",
      })
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("garde la saisie et affiche l'erreur du serveur", async () => {
    vi.mocked(createEvenement).mockResolvedValue({ ok: false, error: "L'événement doit finir avant minuit : réduis la durée ou commence plus tôt." });
    const onSaved = vi.fn();
    render(<EvenementForm dateParDefaut="2026-10-04" onSaved={onSaved} />);

    await userEvent.type(screen.getByLabelText("Titre"), "Nuit");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    expect((await screen.findByRole("alert")).textContent).toBe("L'événement doit finir avant minuit : réduis la durée ou commence plus tôt.");
    expect((screen.getByLabelText("Titre") as HTMLInputElement).value).toBe("Nuit");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("modifie un événement existant et propose la suppression", async () => {
    vi.mocked(updateEvenement).mockResolvedValue({ ok: true, data: undefined });
    const onSupprimer = vi.fn();
    const onSaved = vi.fn();
    render(
      <EvenementForm
        evenement={{
          id: "e1",
          titre: "Appel",
          date: "2026-10-05",
          heure: "09:00:00",
          heure_fin: "09:45:00",
          notes: null,
          toute_la_journee: false,
          rappel_minutes: null,
          rappel_occurrence_envoyee: null,
          recurrence_frequence: null,
          recurrence_fin: null,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-01T00:00:00Z",
        }}
        dateParDefaut="2026-10-04"
        onSaved={onSaved}
        onSupprimer={onSupprimer}
      />
    );

    expect((screen.getByLabelText("Durée") as HTMLSelectElement).value).toBe("45");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(updateEvenement).toHaveBeenCalledWith("e1", {
        titre: "Appel",
        date: "2026-10-05",
        heure: "09:00",
        dureeMinutes: 45,
        toute_la_journee: false,
        rappelMinutes: null,
        recurrenceFrequence: null,
        recurrenceFin: null,
        notes: "",
      })
    );

    await userEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    expect(onSupprimer).toHaveBeenCalledTimes(1);
  });

  it("journée entière avec rappel la veille et répétition hebdomadaire", async () => {
    vi.mocked(createEvenement).mockResolvedValue({ ok: true, data: { id: "e2" } });
    render(<EvenementForm dateParDefaut="2026-10-04" onSaved={vi.fn()} />);

    await userEvent.type(screen.getByLabelText("Titre"), "Anniversaire");
    await userEvent.click(screen.getByRole("switch", { name: "Journée entière" }));
    expect(screen.queryByLabelText("Heure")).toBeNull();
    // Rappel et répétition sont repliés par défaut.
    expect(screen.queryByLabelText("Rappel")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Rappel, répétition, notes/ }));
    await userEvent.selectOptions(screen.getByLabelText("Rappel"), "1440");
    await userEvent.selectOptions(screen.getByLabelText("Répétition"), "annuel");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() =>
      expect(createEvenement).toHaveBeenCalledWith(
        expect.objectContaining({
          titre: "Anniversaire",
          toute_la_journee: true,
          rappelMinutes: 1440,
          recurrenceFrequence: "annuel",
        })
      )
    );
  });

  it("ouvre d'emblée le volet quand l'événement a déjà un rappel ou une répétition", () => {
    render(
      <EvenementForm
        evenement={{
          id: "e3",
          titre: "Réunion",
          date: "2026-10-05",
          heure: "09:00:00",
          heure_fin: "10:00:00",
          notes: null,
          toute_la_journee: false,
          rappel_minutes: 30,
          rappel_occurrence_envoyee: null,
          recurrence_frequence: "hebdomadaire",
          recurrence_fin: null,
          created_at: "2026-10-01T00:00:00Z",
          updated_at: "2026-10-01T00:00:00Z",
        }}
        dateParDefaut="2026-10-04"
        onSaved={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: /Rappel, répétition, notes/ }).getAttribute("aria-expanded")).toBe("true");
    expect((screen.getByLabelText("Rappel") as HTMLSelectElement).value).toBe("30");
    expect((screen.getByLabelText("Répétition") as HTMLSelectElement).value).toBe("hebdomadaire");
  });

  const existant = {
    id: "e4",
    titre: "Dîner",
    date: "2026-10-12",
    dateOrigine: "2026-10-05",
    heure: "20:00:00",
    heure_fin: "22:00:00",
    notes: "Apporter le vin" as string | null,
    toute_la_journee: false,
    rappel_minutes: null,
    rappel_occurrence_envoyee: null,
    recurrence_frequence: null as "hebdomadaire" | null,
    recurrence_fin: null,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
  };

  it("montre les notes existantes et les renvoie telles quelles", async () => {
    vi.mocked(updateEvenement).mockResolvedValue({ ok: true, data: undefined });
    render(<EvenementForm evenement={existant} dateParDefaut="2026-10-04" onSaved={vi.fn()} />);
    expect((screen.getByLabelText(/^Notes/) as HTMLTextAreaElement).value).toBe("Apporter le vin");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(updateEvenement).toHaveBeenLastCalledWith("e4", expect.objectContaining({ notes: "Apporter le vin" }))
    );
  });

  it("prévient qu'un événement répété se modifie pour toute la série", () => {
    render(
      <EvenementForm evenement={{ ...existant, recurrence_frequence: "hebdomadaire" }} dateParDefaut="2026-10-04" onSaved={vi.fn()} />
    );
    expect(screen.getByText(/s'applique à toute la série/)).toBeTruthy();
    expect((screen.getByLabelText("Première date") as HTMLInputElement).value).toBe("2026-10-05");
  });

  it("journée entière repassée en horaire : heure et durée utilisables, pas 00:00 et 24 h", async () => {
    render(
      <EvenementForm
        evenement={{ ...existant, toute_la_journee: true, heure: "00:00:00", heure_fin: "23:59:00" }}
        dateParDefaut="2026-10-04"
        onSaved={vi.fn()}
      />
    );
    await userEvent.click(screen.getByRole("switch", { name: "Journée entière" }));
    expect((screen.getByLabelText("Heure") as HTMLInputElement).value).not.toBe("00:00");
    expect(Number((screen.getByLabelText("Durée") as HTMLSelectElement).value)).toBeLessThanOrEqual(60);
  });

  it("créneau de 23:30 choisi sur la grille : la durée proposée tient avant minuit", () => {
    render(<EvenementForm dateParDefaut="2026-10-04" heureInitiale="23:30" onSaved={vi.fn()} />);
    expect((screen.getByLabelText("Durée") as HTMLSelectElement).value).toBe("30");
  });

  it("feuille refermée pendant l'envoi : l'échec est annoncé, avec le titre", async () => {
    let repondre!: (r: { ok: false; error: string }) => void;
    vi.mocked(createEvenement).mockReturnValue(new Promise((r) => (repondre = r)) as never);
    const { unmount } = render(<EvenementForm dateParDefaut="2026-10-04" onSaved={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Titre"), "Dentiste");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    unmount();
    await act(async () => repondre({ ok: false, error: "Base indisponible." }));
    expect(getToasts().at(-1)).toMatchObject({ text: "« Dentiste » : Base indisponible.", tone: "error" });
  });

  it("à 23 h 10, propose 23 h 30 et non une heure déjà passée", () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T22:10:00Z") });
    try {
      render(<EvenementForm dateParDefaut="2026-12-24" onSaved={vi.fn()} />);
      expect(screen.getByLabelText("Heure")).toHaveValue("23:30");
      expect(screen.getByLabelText("Durée")).toHaveValue("30");
    } finally {
      vi.useRealTimers();
    }
  });
});
