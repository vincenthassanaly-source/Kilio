"use client";

import { useId } from "react";
import { lienItineraire, lienMail, lienTel, type Contact } from "@/lib/carnet-adresses/contacts";
import { metaText, pillTag, primaryButton, secondaryButton } from "@/lib/ui";
import { EmailIcon, ItineraireIcon, ModifierIcon, TelephoneIcon } from "./icones";

// Les trois actions ont la même forme (cible de 44 px, texte + pictogramme) ;
// « Appeler » est la seule en vert plein : c'est le geste pour lequel on ouvre
// un carnet d'adresses (One Accent Rule : les actions secondaires restent
// bordées, aucune autre teinte).
const ACTION = "inline-flex min-h-11 min-w-0 items-center justify-center gap-2 !px-3 text-label";

// Grille des actions selon leur nombre. Trois actions ne tiennent pas sur une
// ligne de téléphone (≈ 313 px utiles à 375 px) : « Appeler » prend alors toute
// la première ligne et les deux actions bordées se partagent la seconde, au lieu
// de laisser « Itinéraire » seul en bas. Sur une fiche assez large (conteneur
// ≥ 26rem), les trois reviennent sur une seule ligne.
const GRILLE_ACTIONS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 @min-[26rem]:grid-cols-3 [&>:first-child]:col-span-2 @min-[26rem]:[&>:first-child]:col-span-1",
};

export function ContactLigne({
  contact,
  afficherRole,
  onModifier,
}: {
  contact: Contact;
  /** Faux quand la liste est déjà rangée sous le titre du rôle. */
  afficherRole: boolean;
  onModifier: () => void;
}) {
  const itineraire = lienItineraire(contact);
  const lieu = [contact.adresse, contact.ville].filter(Boolean).join(", ");
  const nbActions = [contact.telephone, contact.email, itineraire].filter(Boolean).length;
  // Le nom accessible du bouton reste « Modifier X » ; le détail (numéro,
  // adresse, note) est relu en description au lieu d'être masqué par l'aria-label.
  const idDetail = useId();
  const aDuDetail = Boolean(contact.telephone || lieu || contact.note);

  return (
    <li className="@container flex flex-col gap-3 rounded-row border border-line bg-surface p-3.5 shadow-card">
      <button
        type="button"
        onClick={onModifier}
        aria-label={`Modifier ${contact.nom}`}
        aria-describedby={aDuDetail ? idDetail : undefined}
        className="relative -m-1 flex min-w-0 flex-col gap-1 rounded-xl p-1 text-left after:absolute after:inset-x-0 after:-inset-y-2 transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 break-words text-body font-semibold leading-snug text-ink">{contact.nom}</span>
          <span className="mt-0.5 flex max-w-[50%] shrink-0 items-center gap-2">
            {afficherRole && contact.role && (
              <span className="min-w-0">
                <span className={`${pillTag} block truncate`}>{contact.role}</span>
              </span>
            )}
            <span className="shrink-0 text-ink-3">
              <ModifierIcon size={16} />
            </span>
          </span>
        </span>
        {aDuDetail && (
          <span id={idDetail} className="flex min-w-0 flex-col gap-1 break-words">
            {contact.telephone && <span className={metaText}>{contact.telephone}</span>}
            {lieu && <span className="text-small text-ink-2 text-pretty">{lieu}</span>}
            {contact.note && <span className="line-clamp-2 text-small text-ink-3 text-pretty">{contact.note}</span>}
          </span>
        )}
      </button>

      {nbActions > 0 && (
        <div className={`grid gap-2 ${GRILLE_ACTIONS[nbActions]}`}>
          {contact.telephone && (
            <a href={lienTel(contact.telephone)} aria-label={`Appeler ${contact.nom}`} className={`${primaryButton} ${ACTION}`}>
              <TelephoneIcon />
              Appeler
            </a>
          )}
          {contact.email && (
            <a href={lienMail(contact.email)} aria-label={`Écrire à ${contact.nom}`} className={`${secondaryButton} ${ACTION}`}>
              <EmailIcon />
              E-mail
            </a>
          )}
          {itineraire && (
            <a
              href={itineraire}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Itinéraire vers ${contact.nom}`}
              className={`${secondaryButton} ${ACTION}`}
            >
              <ItineraireIcon />
              Itinéraire
            </a>
          )}
        </div>
      )}
    </li>
  );
}
