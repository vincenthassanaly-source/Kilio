import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import type { Capture } from "./compute";

/** Pose l'état renvoyé par le serveur dans la liste affichée ; une capture classée en sort. */
export async function poserCapture(queryClient: QueryClient, capture: Capture) {
  // Une lecture partie avant cette écriture rapporterait l'ancien état.
  if (queryClient.getQueryData(queryKeys.captures)) await queryClient.cancelQueries({ queryKey: queryKeys.captures });
  if (!queryClient.getQueryData(queryKeys.captures)) {
    // Liste pas encore lue : ne pas faire passer cette seule capture pour toute la liste.
    await queryClient.invalidateQueries({ queryKey: queryKeys.captures });
    return;
  }
  queryClient.setQueryData<Capture[]>(queryKeys.captures, (liste = []) => {
    const autres = liste.filter((c) => c.id !== capture.id);
    if (capture.classee) return autres;
    return [...autres, capture].sort((a, b) => Date.parse(b.creeLe) - Date.parse(a.creeLe));
  });
}

export async function retirerCapture(queryClient: QueryClient, id: string) {
  await queryClient.cancelQueries({ queryKey: queryKeys.captures });
  queryClient.setQueryData<Capture[]>(queryKeys.captures, (liste) => liste?.filter((c) => c.id !== id));
}
