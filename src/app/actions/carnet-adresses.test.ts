// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONTACT_VIDE } from "@/lib/carnet-adresses/contacts";
import { ecritures, fauxSupabase, type Repondre } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidatePath: vi.fn(), gemini: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: etat.revalidatePath }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
vi.mock("@/lib/gemini/appel", () => ({ appelerGemini: etat.gemini, MESSAGE_QUOTA_GEMINI: "Quota atteint." }));

const ID = "11111111-1111-4111-8111-111111111111";
const FICHE = { ...CONTACT_VIDE, nom: "Marie Durand", role: "Kiné" };

let actions: typeof import("./carnet-adresses");

function brancher(repondre?: Repondre) {
  const fake = fauxSupabase(repondre);
  etat.client = fake.client;
  return fake;
}

beforeEach(async () => {
  vi.clearAllMocks();
  etat.gemini.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Module neuf à chaque test : le compteur de débit de Gemini vit au niveau du module.
  vi.resetModules();
  actions = await import("./carnet-adresses");
});

describe("getContacts", () => {
  it("cache le détail technique d'une erreur de base", async () => {
    brancher(() => ({ error: { message: "relation contacts does not exist" } }));
    expect(await actions.getContacts()).toEqual({ ok: false, error: "Impossible de charger le carnet d'adresses. Réessaie." });
  });
});

describe("creerContact et modifierContact", () => {
  it("écrit la fiche nettoyée, null pour les champs vides", async () => {
    const fake = brancher(() => ({ data: { id: ID } }));
    expect((await actions.creerContact({ ...FICHE, nom: "  Marie   Durand " })).ok).toBe(true);
    expect(ecritures(fake.appels, "contacts", "insert")[0].payload).toEqual({
      nom: "Marie Durand",
      role: "Kiné",
      telephone: null,
      email: null,
      adresse: null,
      ville: null,
      note: null,
    });
  });

  it("n'écrit rien pour une fiche invalide ou un identifiant invalide", async () => {
    const fake = brancher();
    expect((await actions.creerContact(CONTACT_VIDE)).ok).toBe(false);
    expect((await actions.modifierContact("pas-un-uuid", FICHE)).ok).toBe(false);
    expect((await actions.supprimerContact("pas-un-uuid")).ok).toBe(false);
    expect(fake.appels).toEqual([]);
  });

  it("signale un contact supprimé entre-temps", async () => {
    brancher(() => ({ data: null }));
    expect(await actions.modifierContact(ID, FICHE)).toEqual({ ok: false, error: "Contact introuvable." });
  });
});

describe("supprimerContact", () => {
  it("ne supprime que le contact demandé", async () => {
    const fake = brancher();
    expect((await actions.supprimerContact(ID)).ok).toBe(true);
    expect(ecritures(fake.appels, "contacts", "delete")[0].filtres).toEqual([["eq", "id", ID]]);
  });
});

describe("interpreterContact", () => {
  it("propose une fiche sans rien écrire", async () => {
    const fake = brancher(() => ({ data: [{ role: "Kiné" }] }));
    etat.gemini.mockResolvedValue({ ok: true, brut: FICHE });
    expect(await actions.interpreterContact(" kiné Marie Durand ")).toEqual({ ok: true, data: FICHE });
    expect(ecritures(fake.appels, "contacts")).toEqual([]);
  });

  it("réessaie une fois après une panne, mais pas quand le quota est atteint", async () => {
    brancher();
    etat.gemini.mockResolvedValueOnce({ ok: false, code: "erreur", detail: "503" }).mockResolvedValueOnce({ ok: true, brut: FICHE });
    expect((await actions.interpreterContact("Marie")).ok).toBe(true);
    expect(etat.gemini).toHaveBeenCalledTimes(2);

    etat.gemini.mockClear();
    etat.gemini.mockResolvedValue({ ok: false, code: "quota", detail: "429" });
    expect(await actions.interpreterContact("Marie")).toEqual({ ok: false, error: "Quota atteint." });
    expect(etat.gemini).toHaveBeenCalledTimes(1);
  });

  it("plafonne le nombre de lectures par minute", async () => {
    brancher();
    etat.gemini.mockResolvedValue({ ok: true, brut: FICHE });
    for (let i = 0; i < 8; i++) expect((await actions.interpreterContact("Marie")).ok).toBe(true);
    expect(await actions.interpreterContact("Marie")).toEqual({ ok: false, error: "Trop de demandes, réessaie dans une minute." });
    expect(etat.gemini).toHaveBeenCalledTimes(8);
  });
});
