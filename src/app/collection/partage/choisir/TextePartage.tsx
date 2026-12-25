"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LONGUEUR_MAX_CAPTURE } from "@/lib/captures/compute";
import { capturer } from "@/lib/captures/locales";
import { lireTextePartage } from "@/lib/partage/capture";
import type { TexteTache } from "@/lib/partage/tache";
import type { Tables } from "@/lib/supabase/types";
import { card, emptyState, errorText, metaText } from "@/lib/ui";
import { DestinationPartage, choix } from "./DestinationPartage";

const TITRE_TACHE_MAX = 200;
const sansAbonnement = () => () => {};

/**
 * Texte ou lien partagé : « À classer » en premier, puis « Ajouter une tâche »
 * (`choixTache`, absent pour une vidéo, qui propose les collections à la place).
 * `id` vient du partage : revenir en arrière ou toucher deux fois ne crée pas une
 * deuxième capture.
 */
export function TextePartage({
  id,
  choixTache,
}: {
  id: string;
  choixTache?: { listes: Tables<"listes_taches">[]; tags: Tables<"tags">[]; texte: TexteTache };
}) {
  const router = useRouter();
  // Le fragment n'existe que dans le navigateur : `null` au rendu serveur.
  const fragment = useSyncExternalStore(sansAbonnement, () => window.location.hash, () => null);
  const texte = fragment === null ? null : lireTextePartage(fragment);
  const envoi = useRef(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(false);

  async function garder() {
    if (!texte || envoi.current) return;
    envoi.current = true;
    setEnCours(true);
    setErreur(false);
    if (await capturer(null, texte, id)) {
      // `replace` : le bouton Retour ne ramène pas à un partage déjà traité.
      router.replace("/");
      return;
    }
    envoi.current = false;
    setEnCours(false);
    setErreur(true);
  }

  if (texte === "") return <p className={emptyState}>Rien reçu. Partage de nouveau le texte ou le lien.</p>;

  const aClasser = (
    <>
      <button type="button" onClick={garder} disabled={texte === null || enCours} aria-busy={enCours} className={`${choix} disabled:opacity-60`}>
        <span className="text-body font-semibold text-ink">{enCours ? "Ajout…" : "À classer"}</span>
        <span className="block text-label text-ink-2">Sur l&apos;accueil, avec une suggestion de rangement</span>
      </button>
      {erreur && (
        <p role="alert" className={errorText}>
          Impossible de garder ce partage. Réessaie.
        </p>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className={`${card} flex flex-col gap-1`}>
        <p className="line-clamp-5 min-h-[1lh] whitespace-pre-line break-words text-body text-ink">{texte}</p>
        {texte !== null && texte.length >= LONGUEUR_MAX_CAPTURE && (
          <p className={metaText}>Texte trop long : seuls les {LONGUEUR_MAX_CAPTURE.toLocaleString("fr-FR")} premiers caractères sont repris.</p>
        )}
      </div>
      {choixTache ? (
        <DestinationPartage
          aClasser={aClasser}
          obtenirFichiers={async () => []}
          listes={choixTache.listes}
          tags={choixTache.tags}
          texte={
            // Le titre d'une tâche est coupé : le texte entier va dans les notes.
            texte && texte.length > TITRE_TACHE_MAX ? { titre: choixTache.texte.titre, notes: texte } : choixTache.texte
          }
        />
      ) : (
        <div className="flex flex-col gap-2">{aClasser}</div>
      )}
    </div>
  );
}
