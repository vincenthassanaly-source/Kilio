"use server";

import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { creerElement, defaireClassement } from "@/lib/captures/classer";
import {
  colonnesPhotoGardee,
  colonnesPropositions,
  LONGUEUR_MAX_CAPTURE,
  poserClassement,
  versCapture,
  type Capture,
  type Classement,
  type NouvelleCapture,
  type PhotoGardee,
} from "@/lib/captures/compute";
import { copierPhoto, retirerCopie } from "@/lib/captures/garder";
import { effacerPhoto, planifierMenage, signerPhoto, signerPhotos } from "@/lib/captures/photo";
import { dateSaisie, lireCapture, modifierCapture, type ClientCaptures } from "@/lib/captures/stockage";
import { erreurElement, lireElement, listeParDefaut, type ElementSaisie } from "@/lib/saisie/compute";
import { createAdminClient } from "@/lib/supabase/admin";
import { CODES_TABLE_ABSENTE } from "@/lib/supabase/codes";
import { estUuid } from "@/lib/uuid";

const MAX_CAPTURES = 200;
const CAPTURE_INTROUVABLE = "Cette capture n'existe plus : elle a été supprimée entre-temps.";
const ECHEC = "L'enregistrement a échoué. Réessaie.";

function journaliser(contexte: string, err: unknown) {
  console.error(`${contexte}:`, err instanceof Error ? err.message : err);
}

/** Captures pas encore classées, la plus récente d'abord. */
export async function getCaptures(): Promise<Capture[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("captures")
    .select("*")
    .is("classee_le", null)
    .order("created_at", { ascending: false })
    .limit(MAX_CAPTURES);
  if (error) {
    // Migration pas encore appliquée : l'accueil s'affiche sans captures.
    if (error.code && CODES_TABLE_ABSENTE.includes(error.code)) return [];
    throw new Error(error.message);
  }
  planifierMenage();
  return signerPhotos(supabase, (data ?? []).map(versCapture));
}

/**
 * Enregistre une capture. Rejouable (file hors ligne) : l'id vient du téléphone et
 * une capture déjà reçue, ou déjà classée, n'est jamais réécrite. Lève en cas
 * d'échec, pour que la file la garde.
 */
export async function creerCapture(nouvelle: NouvelleCapture): Promise<Capture> {
  const texte = typeof nouvelle?.texte === "string" ? nouvelle.texte.trim() : "";
  if (!estUuid(nouvelle?.id) || !texte || texte.length > LONGUEUR_MAX_CAPTURE) throw new Error("Capture invalide.");
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("captures")
    .upsert({ id: nouvelle.id, texte, created_at: dateSaisie(nouvelle.creeLe) }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const capture = await lireCapture(supabase, nouvelle.id);
  if (!capture) throw new Error("Capture introuvable après son enregistrement.");
  return capture;
}

/** Liste choisie supprimée entre-temps, ou jamais choisie : celle par défaut. */
async function completerListe(supabase: ClientCaptures, e: ElementSaisie): Promise<ElementSaisie> {
  if (e.type !== "tache") return e;
  const { data } = await supabase.from("listes_taches").select("id, nom").order("ordre", { ascending: true });
  if (!data || data.some((l) => l.id === e.listeId)) return e;
  return { ...e, listeId: listeParDefaut(data) };
}

export type CaptureClassee = { capture: Capture; classement: Classement; avertissement?: string };

/**
 * « Valider » : crée l'élément dans son module, puis note le classement sur la
 * capture. `propositionId` vaut l'id de la capture quand elle est classée à la main,
 * sans suggestion. Rejouable : une proposition déjà classée n'est pas recréée.
 */
export async function classerCapture(
  captureId: string,
  propositionId: string,
  elementBrut: ElementSaisie
): Promise<ActionResult<CaptureClassee>> {
  if (!estUuid(captureId) || !estUuid(propositionId)) return fail(CAPTURE_INTROUVABLE);
  const lu = lireElement(elementBrut);
  if (!lu) return fail("Destination inconnue.");

  const supabase = createAdminClient();
  try {
    const element = await completerListe(supabase, lu);
    const invalide = erreurElement(element);
    if (invalide) return fail(invalide);

    const avant = await lireCapture(supabase, captureId);
    if (!avant) return fail(CAPTURE_INTROUVABLE);
    const dejaClassee = avant.propositions.find((p) => p.id === propositionId)?.classement;
    if (dejaClassee) return ok({ capture: await signerPhoto(supabase, avant), classement: dejaClassee });
    if (!poserClassement(avant, { id: propositionId, element, classement: null })) {
      return fail("Cette capture a changé entre-temps. Actualise l'accueil.");
    }

    const creation = await creerElement(propositionId, element);
    if (!creation.ok) return fail(creation.error);
    const { classement, avertissement } = creation;

    // Créé mais pas noté sur la capture : elle serait proposée de nouveau, donc on retire l'élément.
    let apres: Capture | null = null;
    try {
      apres = await modifierCapture(supabase, captureId, (c) => {
        if (c.propositions.find((p) => p.id === propositionId)?.classement) return null;
        const propositions = poserClassement(c, { id: propositionId, element, classement });
        return propositions && colonnesPropositions(propositions, new Date().toISOString(), c.photo);
      });
    } catch (err) {
      journaliser("classerCapture", err);
    }
    const pose = apres?.propositions.find((p) => p.id === propositionId)?.classement;
    if (!apres || pose?.destination !== classement.destination) {
      await defaireClassement(classement);
      return fail(ECHEC);
    }
    return ok({ capture: await signerPhoto(supabase, apres), classement: pose, ...(avertissement ? { avertissement } : {}) });
  } catch (err) {
    journaliser("classerCapture", err);
    return fail(ECHEC);
  }
}

/** « Annuler » après un classement : la capture revient dans « À classer », l'élément créé est retiré. */
export async function annulerClassement(captureId: string, propositionId: string): Promise<ActionResult<Capture>> {
  if (!estUuid(captureId) || !estUuid(propositionId)) return fail(CAPTURE_INTROUVABLE);
  const supabase = createAdminClient();
  try {
    let ancien: Classement | null = null;
    // La capture d'abord : une coupure entre les deux laisse un élément en trop, jamais une capture perdue.
    const poser = (classement: Classement | null) =>
      modifierCapture(supabase, captureId, (c) => {
        const actuel = c.propositions.find((p) => p.id === propositionId);
        if (!actuel) return null;
        if (!classement) ancien = actuel.classement;
        const propositions = c.propositions.map((p) => (p.id === propositionId ? { ...p, classement } : p));
        return colonnesPropositions(propositions, new Date().toISOString(), c.photo);
      });

    const capture = await poser(null);
    if (!capture) return fail(CAPTURE_INTROUVABLE);
    if (ancien && !(await defaireClassement(ancien))) {
      await poser(ancien);
      return fail("L'annulation a échoué. Réessaie.");
    }
    return ok(await signerPhoto(supabase, capture));
  } catch (err) {
    journaliser("annulerClassement", err);
    return fail("L'annulation a échoué. Réessaie.");
  }
}

/**
 * Supprime une proposition, ou toute la capture sans `propositionId`. Ce qui est
 * déjà classé n'est pas touché. Une photo reste à classer même sans proposition :
 * écarter la dernière ne la supprime pas. Renvoie la capture s'il en reste quelque chose.
 */
export async function supprimerCapture(captureId: string, propositionId?: string): Promise<ActionResult<Capture | null>> {
  if (!estUuid(captureId) || (propositionId !== undefined && !estUuid(propositionId))) return fail(CAPTURE_INTROUVABLE);
  const supabase = createAdminClient();
  try {
    const garder = (c: Capture) => c.propositions.filter((p) => p.classement || (propositionId && p.id !== propositionId));
    const reste = (c: Capture) => garder(c).length > 0 || (propositionId !== undefined && !!c.photo);
    const capture = await modifierCapture(supabase, captureId, (c) => {
      const restantes = garder(c);
      if (!reste(c) || restantes.length === c.propositions.length) return null;
      return colonnesPropositions(restantes, new Date().toISOString(), c.photo);
    });
    if (!capture) return ok(null);
    if (reste(capture)) return ok(await signerPhoto(supabase, capture));
    const { error } = await supabase.from("captures").delete().eq("id", captureId);
    if (error) throw new Error(error.message);
    if (capture.photo) await effacerPhoto(supabase, captureId);
    return ok(null);
  } catch (err) {
    journaliser("supprimerCapture", err);
    return fail("La capture n'a pas pu être supprimée. Réessaie.");
  }
}

export type PhotoCopiee = { capture: Capture; gardee: PhotoGardee };

/**
 * « Garder la photo » : la copie dans Documents (en vrac) ou, avec `collectionId`,
 * dans une collection. Rejouable : une photo déjà gardée ne l'est pas deux fois.
 */
export async function garderPhoto(captureId: string, collectionId: string | null): Promise<ActionResult<PhotoCopiee>> {
  if (!estUuid(captureId)) return fail(CAPTURE_INTROUVABLE);
  if (collectionId !== null && !estUuid(collectionId)) return fail("Cette collection n'existe plus.");
  const supabase = createAdminClient();
  try {
    const avant = await lireCapture(supabase, captureId);
    if (!avant?.photo) return fail(CAPTURE_INTROUVABLE);
    if (avant.photo.gardee) return ok({ capture: await signerPhoto(supabase, avant), gardee: avant.photo.gardee });

    const copie = await copierPhoto(supabase, avant, collectionId);
    if (!copie.ok) return fail(copie.error);
    // Copiée mais pas notée : on la retire, sinon elle serait gardée sans pouvoir l'annuler.
    let apres: Capture | null = null;
    try {
      apres = await modifierCapture(supabase, captureId, (c) =>
        c.photo && !c.photo.gardee ? colonnesPhotoGardee(c, copie.data, new Date().toISOString()) : null
      );
    } catch (err) {
      journaliser("garderPhoto", err);
    }
    const gardee = apres?.photo?.gardee;
    if (!apres || !gardee) {
      await retirerCopie(copie.data);
      return fail(ECHEC);
    }
    // Gardée ailleurs au même moment (deux onglets) : une seule copie reste.
    if (gardee.module !== copie.data.module) await retirerCopie(copie.data);
    return ok({ capture: await signerPhoto(supabase, apres), gardee });
  } catch (err) {
    journaliser("garderPhoto", err);
    return fail("La photo n'a pas pu être gardée. Réessaie.");
  }
}

/** « Annuler » après « Garder la photo » : retire la copie, la photo revient avec sa capture. */
export async function annulerPhotoGardee(captureId: string): Promise<ActionResult<Capture>> {
  if (!estUuid(captureId)) return fail(CAPTURE_INTROUVABLE);
  const supabase = createAdminClient();
  try {
    let ancienne: PhotoGardee | null = null;
    const poser = (gardee: PhotoGardee | null) =>
      modifierCapture(supabase, captureId, (c) => {
        if (!c.photo) return null;
        if (!gardee) ancienne = c.photo.gardee;
        return colonnesPhotoGardee(c, gardee, new Date().toISOString());
      });

    const capture = await poser(null);
    if (!capture) return fail(CAPTURE_INTROUVABLE);
    // L'original est effacé un jour après le classement : la copie est alors la seule.
    if (!capture.photo) return fail("Trop tard pour annuler : supprime la photo depuis le module où elle est gardée.");
    if (ancienne && !(await retirerCopie(ancienne))) {
      await poser(ancienne);
      return fail("L'annulation a échoué. Réessaie.");
    }
    return ok(await signerPhoto(supabase, capture));
  } catch (err) {
    journaliser("annulerPhotoGardee", err);
    return fail("L'annulation a échoué. Réessaie.");
  }
}
