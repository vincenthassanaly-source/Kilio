// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const actions = vi.hoisted(() => ({ setTacheFait: vi.fn() }));
vi.mock("@/app/actions/taches", () => actions);

import { POST } from "./route";

const ID = "123e4567-e89b-12d3-a456-426614174000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function requete(corps: unknown, site = "same-origin"): NextRequest {
  return new Request("http://localhost/x", {
    method: "POST",
    headers: { "sec-fetch-site": site },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/taches/[id]/marquer-fait", () => {
  it("marque la tâche faite avec l'échéance reçue", async () => {
    actions.setTacheFait.mockResolvedValue(undefined);
    const res = await POST(requete({ echeance: "2026-05-04" }), ctx(ID));
    expect(res.status).toBe(200);
    expect(actions.setTacheFait).toHaveBeenCalledWith(ID, true, "2026-05-04");
  });

  it("ignore une échéance mal formée (corps absent ou invalide compris)", async () => {
    actions.setTacheFait.mockResolvedValue(undefined);
    await POST(requete({ echeance: "demain" }), ctx(ID));
    await POST(requete("pas du json"), ctx(ID));
    expect(actions.setTacheFait).toHaveBeenNthCalledWith(1, ID, true, undefined);
    expect(actions.setTacheFait).toHaveBeenNthCalledWith(2, ID, true, undefined);
  });

  it("404 sur un id qui n'est pas un UUID", async () => {
    const res = await POST(requete({}), ctx("pas-un-uuid"));
    expect(res.status).toBe(404);
    expect(actions.setTacheFait).not.toHaveBeenCalled();
  });

  it("403 inter-sites", async () => {
    const res = await POST(requete({}, "cross-site"), ctx(ID));
    expect(res.status).toBe(403);
    expect(actions.setTacheFait).not.toHaveBeenCalled();
  });

  it("500 si l'action lève", async () => {
    actions.setTacheFait.mockRejectedValue(new Error("db"));
    const res = await POST(requete({}), ctx(ID));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Erreur serveur." });
  });
});
