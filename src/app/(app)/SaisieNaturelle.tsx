"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import { interpreterSaisie } from "@/app/actions/saisie";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { LONGUEUR_MAX_SAISIE, type ElementSaisie } from "@/lib/saisie/compute";
import { errorText, inputAvecIcone, primaryButton } from "@/lib/ui";
import { precharger } from "@/lib/prechargement";

// Aperçu : visible seulement après une réponse de Gemini, donc téléchargé
// pendant l'attente de celle-ci (voir `envoyer`).
const chargerApercu = () => import("./ApercuSaisie");
const ApercuSaisie = dynamic(() => chargerApercu().then((m) => m.ApercuSaisie), { ssr: false });

/**
 * Barre « Ajoute… » de l'accueil : une phrase libre, interprétée par Gemini
 * seulement à la demande (bouton ou Entrée), puis un aperçu modifiable. Le
 * texte tapé est conservé tant que rien n'a été ajouté.
 */
export function SaisieNaturelle({
  valeur,
  onValeur,
  prefixe,
  masquee = false,
}: {
  // Texte contrôlé : partagé avec la recherche dans le champ unique de l'accueil.
  valeur?: string;
  onValeur?: (texte: string) => void;
  // Remplace l'icône « + » (sélecteur de mode du champ unique).
  prefixe?: ReactNode;
  // Champ caché (mode recherche) : l'interprétation en cours continue et son
  // aperçu s'ouvre quand même, au lieu d'être perdu en changeant de mode.
  masquee?: boolean;
} = {}) {
  const uid = useId();
  const [texteInterne, setTexteInterne] = useState("");
  const texte = valeur ?? texteInterne;
  const setTexte = onValeur ?? setTexteInterne;
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [apercu, setApercu] = useState<ElementSaisie[] | null>(null);
  // Phrase interprétée : après l'ajout, on n'efface que celle-là, pas un texte
  // tapé entre-temps.
  const phraseRef = useRef("");
  // Ajout partiel : titres restants, qui remplacent la phrase à la fermeture
  // (la renvoyer entière recréerait ce qui est déjà ajouté).
  const resteRef = useRef<string | null>(null);

  function fermer() {
    const suite = resteRef.current;
    resteRef.current = null;
    if (suite !== null && texte.trim() === phraseRef.current) setTexte(suite);
    setApercu(null);
  }
  // Le bouton retour du téléphone ferme l'aperçu (et ne quitte pas l'app).
  useBackClose(apercu !== null, fermer);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const phrase = texte.trim();
    if (!phrase || enCours) return;
    setEnCours(true);
    setErreur(null);
    phraseRef.current = phrase;
    precharger(chargerApercu);
    const resultat = await runAction(() => interpreterSaisie(phrase), {
      silencieux: true,
      erreur: "Impossible d'interpréter la phrase. Réessaie.",
    });
    setEnCours(false);
    if (resultat.ok) setApercu(resultat.data);
    else setErreur(resultat.error);
  }

  return (
    <>
      {!masquee && (
        <form onSubmit={envoyer} className="flex flex-col gap-1.5" aria-label="Ajouter en langage naturel">
          <div className="flex items-center gap-2">
            <label htmlFor={`${uid}-texte`} className="sr-only">
              Ajouter une tâche ou un événement en une phrase
            </label>
            <div className="relative min-w-0 flex-1">
              {prefixe ?? (
                // « + » : signale la saisie (ajoute), distincte de la recherche (loupe).
                <svg
                  aria-hidden
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--ink-3)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              )}
              <input
                id={`${uid}-texte`}
                type="text"
                value={texte}
                onChange={(e) => {
                  setTexte(e.target.value);
                  // L'erreur portait sur la phrase précédente : elle s'efface dès
                  // qu'on la corrige, au lieu de rester affichée sous un texte neuf.
                  if (erreur) setErreur(null);
                }}
                placeholder="Ajoute… ex. dentiste"
                enterKeyHint="send"
                autoComplete="off"
                maxLength={LONGUEUR_MAX_SAISIE}
                aria-describedby={erreur ? `${uid}-erreur` : undefined}
                className={`${inputAvecIcone} min-h-11 w-full text-ellipsis placeholder:text-ink-2 ${prefixe ? "pl-[5.5rem]" : ""}`}
              />
            </div>
            {/* Pendant l'interprétation, le mot reste (transparent) pour garder la
                largeur et le nom du bouton ; une roue tourne à sa place. */}
            <button
              type="submit"
              disabled={enCours || texte.trim() === ""}
              aria-busy={enCours}
              className={`${primaryButton} relative min-h-11 min-w-[5.5rem] shrink-0 py-0 text-label`}
            >
              <span className={enCours ? "opacity-0" : undefined}>Ajouter</span>
              {enCours && (
                <span
                  aria-hidden
                  className="absolute inset-0 m-auto h-4 w-4 animate-spin rounded-full border-2 border-on-kcal/35 border-t-on-kcal motion-reduce:animate-none"
                />
              )}
            </button>
          </div>
          {erreur && (
            <p id={`${uid}-erreur`} role="alert" className={errorText}>
              {erreur}
            </p>
          )}
        </form>
      )}

      <AnimatePresence>
        {apercu && (
          <Modal key="apercu-saisie" title="Vérifie avant d'ajouter" onClose={() => history.back()}>
            <ApercuSaisie
              initiaux={apercu}
              onTermine={(ajoute) => {
                if (ajoute) resteRef.current = "";
                fermer();
              }}
              onPartiel={(titres) => {
                resteRef.current = titres.join(", ").slice(0, LONGUEUR_MAX_SAISIE);
              }}
            />
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
