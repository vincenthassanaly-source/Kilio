import { FREQUENCE_LABELS } from "@/lib/date/recurrence";
import { DUREE_EVENEMENT_PAR_DEFAUT } from "@/lib/evenements/compute";
import { libelleRappel, type ElementSaisie } from "@/lib/saisie/compute";
import { libelleDuree } from "@/lib/taches/compute";

const formatJour = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Détails d'une proposition, lus avant de toucher « Valider » : tout ce qui sera
 * écrit et que la phrase ne disait pas forcément (heure proposée, rappel par
 * défaut, liste déduite…).
 */
export function resumeElement(e: ElementSaisie, listes: { id: string; nom: string }[] = []): string[] {
  if (e.type === "courses") return [];
  if (e.type === "note") return e.notes.trim() && e.notes.trim() !== e.titre.trim() ? [e.notes.trim()] : [];

  const details: string[] = [];
  if (e.date) details.push(formatJour.format(new Date(`${e.date}T00:00:00Z`)));
  else if (e.type === "evenement") details.push("Date à préciser");
  if (e.touteLaJournee) details.push("Toute la journée");
  else if (e.heure && (e.date || e.type === "evenement")) details.push(e.heureProposee ? `${e.heure} (proposée)` : e.heure);
  else if (e.type === "evenement") details.push("Heure à préciser");
  if (e.type === "evenement" && !e.touteLaJournee) details.push(libelleDuree(e.dureeMinutes ?? DUREE_EVENEMENT_PAR_DEFAUT));
  if (e.rappelMinutes !== null && (e.heure || e.touteLaJournee)) {
    details.push(`Rappel : ${libelleRappel(e.rappelMinutes, e.touteLaJournee).toLocaleLowerCase("fr-FR")}`);
  }
  if (e.frequence) details.push(FREQUENCE_LABELS[e.frequence]);
  if (e.type === "tache") {
    const liste = listes.find((l) => l.id === e.listeId);
    if (liste) details.push(liste.nom);
    const tags = e.tagIds.length + e.nouveauxTags.length;
    if (tags > 0) details.push(tags === 1 ? "1 tag" : `${tags} tags`);
    if (e.sousTaches.length > 0) details.push(e.sousTaches.length === 1 ? "1 sous-tâche" : `${e.sousTaches.length} sous-tâches`);
  }
  if (e.notes.trim()) details.push("Avec des notes");
  return details;
}
