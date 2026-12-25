import type { Appel, Reponse } from "./fake-supabase";
import type { Tables, TablesInsert } from "@/lib/supabase/types";

/** Table `captures` en mémoire pour `fauxSupabase` : filtres eq, neq, is, in, lt, not is ; `or` toujours vrai. */
export function tableCaptures() {
  let lignes: Tables<"captures">[] = [];
  const correspond = (l: Tables<"captures">, filtres: unknown[][]) =>
    filtres.every(([op, col, valeur]) => {
      const v = l[col as keyof Tables<"captures">];
      if (op === "eq" || op === "is") return v === valeur;
      if (op === "neq") return v !== valeur;
      if (op === "in") return (valeur as unknown[]).includes(v);
      if (op === "lt") return v !== null && Date.parse(String(v)) < Date.parse(String(valeur));
      if (op === "not") return v !== null;
      return true;
    });

  function repondre(a: Appel): Reponse | undefined {
    if (a.table !== "captures") return undefined;
    const visees = lignes.filter((l) => correspond(l, a.filtres));
    const rendre = (r: Tables<"captures">[]): Reponse => ({ data: a.terminal ? (r[0] ?? null) : r });
    if (a.action === "upsert") {
      const nouvelle = a.payload as TablesInsert<"captures"> & { id: string; created_at: string };
      if (!lignes.some((l) => l.id === nouvelle.id)) {
        lignes.push({ etat_analyse: "a_analyser", analyse_demandee_le: null, propositions: [], revision: 0, classee_le: null, photo_path: null, photo_gardee: null, ...nouvelle });
      }
      return { data: null };
    }
    if (a.action === "update") {
      const maj = visees.map((l) => JSON.parse(JSON.stringify({ ...l, ...(a.payload as object) })) as Tables<"captures">);
      lignes = lignes.map((l) => maj.find((m) => m.id === l.id) ?? l);
      return rendre(maj);
    }
    if (a.action === "delete") {
      lignes = lignes.filter((l) => !visees.includes(l));
      return { data: null };
    }
    return rendre(visees);
  }

  return {
    repondre,
    lignes: () => lignes,
    poser: (patch: Partial<Tables<"captures">> & { id: string; texte: string }) => {
      repondre({ table: "captures", action: "upsert", payload: { created_at: "2026-12-25T10:00:00+00:00", ...patch }, filtres: [], modificateurs: [] });
    },
  };
}
