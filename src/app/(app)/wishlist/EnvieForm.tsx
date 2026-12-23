"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useIsPresent } from "framer-motion";
import { creerEnvie, modifierEnvie } from "@/app/actions/wishlist";
import { showErrorToast } from "@/components/toast/toast-store";
import { useUneFois } from "@/hooks/useUneFois";
import { runAction } from "@/lib/actions/runAction";
import { TAILLE_MAX_REQUETE_OCTETS, compresserFormData, formatTaille } from "@/lib/images/compression";
import { dangerButton, errorText, input, label, primaryButton, secondaryButton, textButton } from "@/lib/ui";
import {
  ENVIE_VIDE,
  LONGUEUR_MAX_NOM,
  LONGUEUR_MAX_POUR,
  PRIX_MAX,
  ajouterEtiquette,
  estCadeau,
  lirePrix,
  nettoyerEnvie,
  versSaisie,
  type Envie,
  type EnvieSaisie,
} from "@/lib/wishlist/envies";
import { EtiquettesChamp } from "./EtiquettesChamp";
import { AppareilPhotoIcon, ArticleIcon } from "./icones";

/** Champ que vise une erreur de saisie : le message s'affiche sous lui et le focus y revient. */
type ChampFautif = "nom" | "prix";

/** Repère le champ en cause d'un refus de `nettoyerEnvie` (mêmes contrôles, dans le même ordre). */
function champFautif(saisie: EnvieSaisie): ChampFautif | null {
  const nom = saisie.nom.trim();
  if (!nom || nom.length > LONGUEUR_MAX_NOM) return "nom";
  const prix = lirePrix(saisie.prix);
  if (prix !== null && (Number.isNaN(prix) || prix > PRIX_MAX)) return "prix";
  return null;
}

/**
 * Garde le focus dans le champ pendant l'appui sur un bouton. Sans cela, quitter
 * le champ d'étiquette ajoute sa pastille (et le champ « Pour qui » avec
 * « Cadeaux ») entre l'appui et le relâchement : le bouton descend sous le doigt
 * et le tap est perdu.
 */
function garderFocus(e: React.MouseEvent) {
  if ((e.target as Element).closest("button, [data-garde-focus]")) e.preventDefault();
}

/**
 * Formulaire d'une envie (création ou modification), affiché dans une feuille.
 * La photo est facultative : elle est compressée ici avant l'envoi (les photos
 * de téléphone dépassent le plafond des Server Actions).
 */
export function EnvieForm({
  envie,
  etiquettesConnues,
  destinatairesConnus,
  onFerme,
  onEnregistre,
  onSupprimer,
}: {
  /** `null` : nouvel article. */
  envie: Envie | null;
  /** Étiquettes déjà utilisées, proposées en pastilles. */
  etiquettesConnues: readonly string[];
  /** Destinataires de cadeaux déjà saisis, proposés à la saisie. */
  destinatairesConnus: readonly string[];
  onFerme: () => void;
  onEnregistre: (envie: Envie) => void;
  onSupprimer: (envie: Envie) => void;
}) {
  const uid = useId();
  const [champs, setChamps] = useState<EnvieSaisie>(envie ? versSaisie(envie) : ENVIE_VIDE);
  const [etiquetteEnCours, setEtiquetteEnCours] = useState("");
  // La photo choisie et son aperçu local (URL d'objet, libérée dès qu'elle
  // change et à la fermeture de la feuille).
  const [choix, setChoix] = useState<{ fichier: File; apercu: string } | null>(null);
  // Aperçu que le navigateur ne sait pas afficher (HEIC…) ou photo injoignable.
  const [urlEnEchec, setUrlEnEchec] = useState<string | null>(null);
  const [retirer, setRetirer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Champ visé par `erreur` (`null` : erreur générale, affichée au-dessus du bouton).
  const [champErreur, setChampErreur] = useState<ChampFautif | null>(null);
  const nomRef = useRef<HTMLInputElement>(null);
  const prixRef = useRef<HTMLInputElement>(null);
  const apercuCourant = useRef<string | null>(null);

  // La feuille peut être fermée (croix, fond, Retour) pendant l'envoi : l'échec
  // n'a alors plus d'endroit où s'afficher et passe par un toast.
  const present = useIsPresent();
  const presentRef = useRef(true);
  useEffect(() => {
    presentRef.current = present;
    return () => {
      presentRef.current = false;
    };
  }, [present]);

  // Un second tap pendant la fermeture lancerait une seconde suppression, que
  // « Annuler » du premier toast n'arrêterait pas.
  const supprimerUneFois = useUneFois(() => {
    if (envie) onSupprimer(envie);
  });

  useEffect(() => () => {
    if (apercuCourant.current) URL.revokeObjectURL(apercuCourant.current);
  }, []);

  function choisirPhoto(fichier: File | null) {
    if (apercuCourant.current) URL.revokeObjectURL(apercuCourant.current);
    apercuCourant.current = fichier ? URL.createObjectURL(fichier) : null;
    setChoix(fichier && apercuCourant.current ? { fichier, apercu: apercuCourant.current } : null);
  }

  const fichier = choix?.fichier ?? null;
  const apercu = choix?.apercu ?? null;
  const photoActuelle = apercu ?? (!retirer ? (envie?.image_url ?? null) : null);

  /** Saisie dans un champ : son erreur, devenue caduque, disparaît. */
  function saisir(cle: keyof Omit<EnvieSaisie, "etiquettes">, valeur: string) {
    setChamps((a) => ({ ...a, [cle]: valeur }));
    if (champErreur === cle) signaler(null);
  }

  /** Échec après le départ de l'envoi : le formulaire redevient utilisable. */
  function echouer(message: string) {
    setEnvoi(false);
    signaler(message);
    if (!presentRef.current) showErrorToast(message);
  }

  function signaler(message: string | null, champ: ChampFautif | null = null) {
    setErreur(message);
    setChampErreur(message ? champ : null);
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (envoi) return;
    // Une étiquette tapée mais pas encore ajoutée compte aussi.
    const saisie = { ...champs, etiquettes: ajouterEtiquette(champs.etiquettes, etiquetteEnCours, etiquettesConnues) };
    const propre = nettoyerEnvie(saisie);
    if (!propre.ok) {
      const champ = champFautif(saisie);
      signaler(propre.erreur, champ);
      (champ === "nom" ? nomRef : champ === "prix" ? prixRef : null)?.current?.focus();
      return;
    }
    setEnvoi(true);
    signaler(null);
    setChamps(saisie);
    setEtiquetteEnCours("");

    const formData = new FormData();
    formData.set("nom", champs.nom);
    formData.set("prix", champs.prix);
    for (const etiquette of propre.valeur.etiquettes) formData.append("etiquette", etiquette);
    if (propre.valeur.pour) formData.set("pour", propre.valeur.pour);
    if (fichier) formData.set("photo", fichier);
    if (retirer && !fichier) formData.set("retirer_photo", "1");

    try {
      const total = await compresserFormData(formData, ["photo"]);
      if (total > TAILLE_MAX_REQUETE_OCTETS) {
        echouer(`La photo est trop lourde (${formatTaille(total)}). Choisis-en une plus légère.`);
        return;
      }
    } catch {
      echouer("La photo n'a pas pu être lue. Choisis-en une autre.");
      return;
    }

    const resultat = await runAction(() => (envie ? modifierEnvie(envie.id, formData) : creerEnvie(formData)), {
      silencieux: true,
      erreur: envie ? "L'article n'a pas pu être enregistré. Réessaie." : "L'article n'a pas pu être ajouté. Réessaie.",
    });
    // En cas de succès, `envoi` reste vrai : un second tap pendant la fermeture de
    // la feuille créerait l'article en double.
    if (resultat.ok) onEnregistre(resultat.data);
    else echouer(resultat.error);
  }

  const erreurId = `${uid}-erreur`;
  /** Attributs ARIA d'un champ selon qu'il porte l'erreur affichée. */
  const etatChamp = (champ: ChampFautif) =>
    erreur && champErreur === champ ? { "aria-invalid": true, "aria-describedby": erreurId } : {};
  const messageErreur = (
    <p id={erreurId} role="alert" className={`${errorText} text-pretty`}>
      {erreur}
    </p>
  );

  return (
    <form onSubmit={enregistrer} onMouseDown={garderFocus} className="flex flex-col gap-4" aria-busy={envoi} noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-nom`} className={label}>
          Nom
        </label>
        {/* Nouvel article : le nom seul suffit, le clavier s'ouvre directement dessus. */}
        <input
          ref={nomRef}
          id={`${uid}-nom`}
          value={champs.nom}
          onChange={(e) => saisir("nom", e.target.value)}
          maxLength={LONGUEUR_MAX_NOM}
          autoFocus={!envie}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          required
          {...etatChamp("nom")}
          className={`${input} w-full`}
        />
        {erreur && champErreur === "nom" && messageErreur}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-prix`} className={label}>
          Prix estimé en euros <span className="font-normal text-ink-2">(facultatif)</span>
        </label>
        <input
          ref={prixRef}
          id={`${uid}-prix`}
          value={champs.prix}
          onChange={(e) => saisir("prix", e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="49,90"
          {...etatChamp("prix")}
          className={`${input} w-full tabular-nums`}
        />
        {erreur && champErreur === "prix" && messageErreur}
      </div>

      <EtiquettesChamp
        etiquettes={champs.etiquettes}
        connues={etiquettesConnues}
        brouillon={etiquetteEnCours}
        onBrouillon={setEtiquetteEnCours}
        onChange={(etiquettes) => setChamps((a) => ({ ...a, etiquettes }))}
      />

      {/* Le destinataire n'existe que pour un cadeau : le champ suit l'étiquette,
          et le nom saisi est effacé à l'enregistrement si elle est décochée. */}
      {estCadeau(champs.etiquettes) && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-pour`} className={label}>
            Pour qui est ce cadeau ? <span className="font-normal text-ink-2">(facultatif)</span>
          </label>
          <input
            id={`${uid}-pour`}
            value={champs.pour}
            onChange={(e) => saisir("pour", e.target.value)}
            maxLength={LONGUEUR_MAX_POUR}
            list={`${uid}-destinataires`}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="done"
            placeholder="Anouk"
            className={`${input} w-full`}
          />
          <datalist id={`${uid}-destinataires`}>
            {destinatairesConnus.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      )}

      <div role="group" aria-labelledby={`${uid}-photo-titre`} className="flex flex-col gap-2">
        <span id={`${uid}-photo-titre`} className={label}>
          Photo <span className="font-normal text-ink-2">(facultatif)</span>
        </span>
        <div className="flex items-center gap-3.5">
          <span className="relative flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-alt text-ink-3 outline outline-1 -outline-offset-1 outline-ink/10">
            {photoActuelle && photoActuelle !== urlEnEchec ? (
              // `unoptimized` pour l'aperçu local seulement (URL d'objet) : la photo
              // enregistrée fait jusqu'à 1600 px, inutile de la charger entière ici.
              <Image
                src={photoActuelle}
                alt="Aperçu de la photo"
                fill
                sizes="72px"
                unoptimized={apercu !== null}
                onError={() => setUrlEnEchec(photoActuelle)}
                className="object-cover"
              />
            ) : (
              <ArticleIcon />
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            {/* Un seul champ fichier, sans `capture` : le système propose lui-même
                l'appareil photo ou la galerie. */}
            <label data-garde-focus="" className={`${secondaryButton} inline-flex min-h-11 cursor-pointer items-center gap-2 text-label has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-kcal has-[:focus-visible]:ring-offset-2`}>
              <AppareilPhotoIcon />
              {photoActuelle ? "Changer la photo" : "Ajouter une photo"}
              <input
                type="file"
                accept="image/*"
                disabled={envoi}
                className="sr-only"
                onChange={(e) => {
                  const choisi = e.target.files?.[0] ?? null;
                  if (choisi) {
                    choisirPhoto(choisi);
                    setRetirer(false);
                  }
                  e.target.value = "";
                }}
              />
            </label>
            {photoActuelle && (
              <button
                type="button"
                onClick={() => {
                  choisirPhoto(null);
                  setRetirer(true);
                }}
                disabled={envoi}
                aria-label="Retirer la photo"
                className={`${textButton} min-h-11 disabled:opacity-60`}
              >
                Retirer
              </button>
            )}
          </div>
        </div>
      </div>

      {erreur && !champErreur && messageErreur}

      <button type="submit" disabled={envoi} className={`${primaryButton} w-full`}>
        {envoi ? (envie ? "Enregistrement…" : "Ajout…") : envie ? "Enregistrer" : "Ajouter"}
      </button>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onFerme} disabled={envoi} className={`${textButton} disabled:opacity-60`}>
          Annuler
        </button>
        {envie && (
          <button type="button" onClick={supprimerUneFois} disabled={envoi} className={dangerButton}>
            Supprimer
          </button>
        )}
      </div>
    </form>
  );
}
