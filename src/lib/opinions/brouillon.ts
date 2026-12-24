// Modifications non enregistrées d'une idée, gardées EN MÉMOIRE (variable de
// module, comme la saisie clavier du Journal) : elles survivent à un changement
// d'écran par la barre du bas, pas à un rechargement. Des opinions politiques
// ne sont pas écrites en clair dans le stockage du navigateur sans l'avoir décidé.
import { AXES, type ChampsIdee, type Scores } from "./types";

/** `base` : la version de l'idée sur laquelle la saisie a commencé. */
export type BrouillonIdee = { base: ChampsIdee; saisie: ChampsIdee };

const brouillons = new Map<string, BrouillonIdee>();

export function lireBrouillonIdee(id: string): BrouillonIdee | null {
  return brouillons.get(id) ?? null;
}

export function garderBrouillonIdee(id: string, brouillon: BrouillonIdee): void {
  brouillons.set(id, brouillon);
}

export function oublierBrouillonIdee(id: string): void {
  brouillons.delete(id);
}

/**
 * Reporte la saisie sur une version plus récente de l'idée (retouchée depuis le
 * chat, par exemple), champ par champ : ce que je n'ai pas touché prend la
 * valeur du serveur, ce que j'ai modifié reste. Sans cela, enregistrer un seul
 * champ remettait tous les autres à leur ancienne valeur.
 */
export function fusionnerSaisie(base: ChampsIdee, saisie: ChampsIdee, fraiche: ChampsIdee): ChampsIdee {
  const choisir = <K extends Exclude<keyof ChampsIdee, "scores">>(cle: K): ChampsIdee[K] =>
    saisie[cle] === base[cle] ? fraiche[cle] : saisie[cle];
  const scores = { ...fraiche.scores } as Scores;
  for (const { id } of AXES) {
    if (saisie.scores[id] !== base.scores[id]) scores[id] = saisie.scores[id];
  }
  return {
    position: choisir("position"),
    theme: choisir("theme"),
    conviction: choisir("conviction"),
    arguments_pour: choisir("arguments_pour"),
    arguments_contre: choisir("arguments_contre"),
    source: choisir("source"),
    scores,
  };
}

/** Saisie rapide : ce qui reste dans le champ quand l'ajout de `envoyee` a réussi. */
export function resteApresAjout(saisie: string, envoyee: string): string {
  if (saisie === envoyee) return "";
  return saisie.startsWith(envoyee) ? saisie.slice(envoyee.length).trimStart() : saisie;
}
