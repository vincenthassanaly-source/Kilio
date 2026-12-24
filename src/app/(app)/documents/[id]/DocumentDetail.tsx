"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { deleteDocument, type DocumentAvecFichiers } from "@/app/actions/documents";
import { DocumentForm } from "../DocumentForm";
import { ImageLightbox } from "@/components/ImageLightbox";
import { actionsLigne, card, dangerButton, errorText, ghostButton, pillTag, primaryButton, secondaryButton, textButton } from "@/lib/ui";
import { useBackClose } from "@/hooks/useBackClose";
import { useMasques } from "@/lib/actions/elementsMasques";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { chargerFichiers, nomDeFichier, partager, peutPartager, telecharger } from "@/lib/documents/partage";
import { BoutonDescription } from "../BoutonDescription";
import { BoutonRemettreEnVrac } from "../BoutonRemettreEnVrac";
import { BackLink } from "@/components/BackLink";

const TITRE = "text-balance break-words font-display text-heading font-semibold text-ink";

// Tuile d'un fichier (photo à agrandir, PDF à ouvrir) : anneau de focus clavier
// et retour au toucher comme les autres cibles de l'écran. Même fond pour une
// photo (le temps qu'elle charge) et un PDF sans aperçu, qui flottait sur le fond de page.
const TUILE =
  "relative aspect-square w-full overflow-hidden rounded-2xl border border-line bg-surface-alt transition-[opacity,transform] duration-150 ease-[var(--ease-out)] hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

function PdfIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5h9l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" />
      <path d="M9 13h6M9 16.5h4" />
    </svg>
  );
}

export function DocumentDetail({
  document: documentComplet,
  categories,
}: {
  document: DocumentAvecFichiers;
  categories: string[];
}) {
  // Un fichier en cours de suppression (toast « Annuler » encore affiché) n'est
  // ni montré, ni partagé, ni téléchargé.
  const fichiersMasques = useMasques("document-fichier");
  const document = useMemo(
    () => ({ ...documentComplet, fichiers: documentComplet.fichiers.filter((f) => !fichiersMasques.has(f.id)) }),
    [documentComplet, fichiersMasques]
  );
  const [editing, setEditing] = useState(false);
  // Retour ferme la modification au lieu de quitter la fiche avec la saisie.
  useBackClose(editing, () => setEditing(false));
  // « Modifier » disparaît pendant l'édition, le formulaire ensuite : sans cela,
  // le focus clavier repartait du haut de la page à chaque bascule.
  const titreRef = useRef<HTMLHeadingElement>(null);
  const modifierRef = useRef<HTMLButtonElement>(null);
  const etaitEnEdition = useRef(false);
  useEffect(() => {
    if (editing === etaitEnEdition.current) return;
    etaitEnEdition.current = editing;
    (editing ? titreRef.current : modifierRef.current)?.focus();
  }, [editing]);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxAlt, setLightboxAlt] = useState<string>("Photo agrandie");
  const [diffusion, setDiffusion] = useState<"partage" | "telechargement" | null>(null);
  // Fichiers gardés en mémoire après le 1er chargement : le partage natif
  // exige d'être lancé peu après le tap, un 2e essai part donc instantanément.
  // Liés au nom et à la liste des fichiers : une modification les invalide.
  const fichiersCharges = useRef<{ cle: string; fichiers: File[] } | null>(null);

  async function diffuser(mode: "partage" | "telechargement") {
    setError(null);
    setDiffusion(mode);
    try {
      const cle = `${document.nom}|${document.fichiers.map((f) => f.id).join(",")}`;
      if (fichiersCharges.current?.cle !== cle) {
        fichiersCharges.current = {
          cle,
          fichiers: await chargerFichiers(
            document.fichiers.map((fichier, index) => ({
              url: fichier.url,
              nom: nomDeFichier(
                document.nom,
                fichier.role ?? (document.fichiers.length > 1 ? String(index + 1) : null),
                fichier.url
              ),
            }))
          ),
        };
      }
      const { fichiers } = fichiersCharges.current;
      if (mode === "partage" && peutPartager(fichiers)) {
        await partager(fichiers, document.nom);
      } else {
        // Téléchargement demandé, ou partage natif indisponible (ordinateur).
        fichiers.forEach(telecharger);
      }
    } catch (e) {
      console.error("Partage / téléchargement du document impossible", e);
      setError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Le partage a expiré : appuie de nouveau sur Partager."
          : "Impossible de récupérer le fichier. Vérifie ta connexion et réessaie."
      );
    } finally {
      setDiffusion(null);
    }
  }

  if (editing) {
    // Le nom du document reste en titre pendant l'édition : sans lui, l'écran
    // n'avait plus de titre (ni repère visuel, ni h1 pour les lecteurs d'écran).
    return (
      <div className="flex flex-col gap-4">
        <h1 ref={titreRef} tabIndex={-1} className={`${TITRE} focus:outline-none`}>
          {document.nom}
        </h1>
        <div className={card}>
          <DocumentForm
            document={documentComplet}
            categories={categories}
            onDone={() => setEditing(false)}
          />
          <button type="button" onClick={() => setEditing(false)} className={textButton}>
            Annuler
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/documents">Documents</BackLink>

      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <h1 style={{ viewTransitionName: `document-title-${document.id}` }} className={`mt-1 ${TITRE}`}>
            {document.nom}
          </h1>
          {/* Rendu seulement s'il y a une catégorie : sinon un bloc vide ajoutait sa marge. */}
          {document.categorie && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className={pillTag}>{document.categorie}</span>
            </div>
          )}
        </div>
        <div className={actionsLigne}>
          <BoutonDescription document={document} />
          {!document.en_vrac && <BoutonRemettreEnVrac document={document} />}
          <button ref={modifierRef} type="button" onClick={() => setEditing(true)} className={ghostButton}>
            Modifier
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              // Suppression différée : retour à la liste (où le document est
              // masqué), « Annuler » le ramène pendant le délai du toast ; le
              // document et ses fichiers (stockage compris) ne sont supprimés
              // qu'ensuite, même si on quitte l'écran entre-temps. Le serveur ne
              // redirige plus (voir deleteDocument).
              supprimerAvecAnnulation({
                texte: `Document « ${document.nom} » supprimé`,
                ariaLabel: `Annuler la suppression du document « ${document.nom} »`,
                masque: { type: "document", id: document.id },
                masquer: () => router.push("/documents"),
                supprimer: () => deleteDocument(document.id),
                erreur: `Le document « ${document.nom} » n'a pas pu être supprimé. Réessaie.`,
              });
            }}
            className={dangerButton}
          >
            Supprimer
          </button>
        </div>
      </div>

      {document.en_vrac && (
        <p className="text-sm text-ink-2">En vrac : à trier depuis l&apos;onglet Vrac de la liste des documents.</p>
      )}

      {document.notes && <p className="whitespace-pre-wrap text-sm text-ink">{document.notes}</p>}

      {document.fichiers.length > 0 && (
        <ul className="grid grid-cols-2 gap-2">
          {document.fichiers.map((fichier, index) => {
            const caption = fichier.role === "recto" ? "Recto" : fichier.role === "verso" ? "Verso" : null;
            return fichier.fichier_type === "image" ? (
              <li key={fichier.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxSrc(fichier.url);
                    setLightboxAlt(caption ? `${caption} — ${document.nom}` : document.nom);
                  }}
                  className={TUILE}
                  aria-label={caption ? `Agrandir le ${caption.toLowerCase()}` : `Agrandir l'image ${index + 1}`}
                >
                  <Image
                    src={fichier.url}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 45vw, 300px"
                    style={index === 0 ? { viewTransitionName: `document-cover-${document.id}` } : undefined}
                    className="object-cover"
                  />
                </button>
                {caption && <span className="text-center text-xs text-ink-3">{caption}</span>}
              </li>
            ) : (
              <li key={fichier.id} className="flex flex-col gap-1">
                <a
                  href={fichier.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Ouvrir le PDF${caption ? ` (${caption.toLowerCase()})` : document.fichiers.length > 1 ? ` ${index + 1} sur ${document.fichiers.length}` : ""} (nouvel onglet)`}
                  className={`${TUILE} flex flex-col items-center justify-center gap-1.5 text-ink-2`}
                >
                  {fichier.apercu_url ? (
                    <>
                      <Image
                        src={fichier.apercu_url}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 45vw, 300px"
                        className="object-cover object-top"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-background/80 py-1 text-center text-xs font-semibold text-ink">
                        Ouvrir le PDF
                      </span>
                    </>
                  ) : (
                    <>
                      <PdfIcon />
                      <span className="text-xs font-semibold">Ouvrir le PDF</span>
                    </>
                  )}
                </a>
                {caption && <span className="text-center text-xs text-ink-3">{caption}</span>}
              </li>
            );
          })}
        </ul>
      )}

      {/* flex-wrap + basis-40 : en texte agrandi, « Télécharger » passe à la ligne au lieu de déborder. */}
      {document.fichiers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={diffusion !== null}
            aria-busy={diffusion === "partage"}
            onClick={() => void diffuser("partage")}
            className={`${primaryButton} flex-1 basis-40`}
          >
            {diffusion === "partage" ? "Préparation…" : "Partager"}
          </button>
          <button
            type="button"
            disabled={diffusion !== null}
            aria-busy={diffusion === "telechargement"}
            onClick={() => void diffuser("telechargement")}
            className={`${secondaryButton} flex-1 basis-40`}
          >
            {diffusion === "telechargement" ? "Préparation…" : "Télécharger"}
          </button>
        </div>
      )}

      {error && <p role="alert" className={errorText}>{error}</p>}

      {lightboxSrc && (
        <ImageLightbox src={lightboxSrc} alt={lightboxAlt} onClose={() => setLightboxSrc(null)} />
      )}
    </div>
  );
}
