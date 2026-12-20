import { estUuid } from "@/lib/uuid";

export const MAX_TACHES_GROUPEES = 200;

export function idsValides(ids: string[]): string[] | null {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0 || uniques.length > MAX_TACHES_GROUPEES) return null;
  return uniques.every(estUuid) ? uniques : null;
}
