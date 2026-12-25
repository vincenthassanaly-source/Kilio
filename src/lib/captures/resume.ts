import { FREQUENCE_LABELS } from "@/lib/date/recurrence";
import { DUREE_EVENEMENT_PAR_DEFAUT } from "@/lib/evenements/compute";
import { libelleRappel, type ElementSaisie } from "@/lib/saisie/compute";
import { LIBELLE_MEDIA } from "@/lib/films/types";
import { libelleDuree } from "@/lib/taches/compute";
import { estCadeau, formaterPrix, lirePrix } from "@/lib/wishlist/envies";

const formatJour = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Titre affiché : pour un film ou une série, celui qui sera ajouté, pas celui cherché. */
export function titreElement(e: ElementSaisie): string {
  return (e.type === "film" && e.film ? e.film.titre : e.titre).trim();
}

/**
 * Détails d'une proposition, lus avant de toucher « Valider » : tout ce qui sera
 * écrit et que la phrase ne disait pas forcément (heure proposée, rappel par
 * défaut, liste déduite…).
 */
export function resumeElement(e: ElementSaisie, listes: { id: string; nom: string }[] = []): string[] {
  if (e.type === "courses") return [];
  if (e.type === "film") {
    if (!e.film) return ["Titre à choisir"];
    const { un } = LIBELLE_MEDIA[e.film.media];
    return [un.charAt(0).toUpperCase() + un.slice(1), ...(e.film.annee ? [String(e.film.annee)] : [])];
  }
  if (e.type === "wishlist") {
    const prix = lirePrix(e.prix);
    return [
      ...(prix === null ? [] : [Number.isNaN(prix) ? e.prix : formaterPrix(prix)]),
      ...e.etiquettes,
      ...(estCadeau(e.etiquettes) && e.pour.trim() ? [`Pour ${e.pour.trim()}`] : []),
    ];
  }
  if (e.type === "contact") {
    const lieu = [e.adresse, e.ville].filter(Boolean).join(", ");
    return [e.role, e.telephone, e.email, lieu, e.notes].map((x) => x.trim()).filter(Boolean);
  }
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
