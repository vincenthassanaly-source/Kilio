"use client";

import { useId } from "react";
import { lienItineraire, lienMail, lienTel, type Contact } from "@/lib/carnet-adresses/contacts";
import { metaText, pillTag, primaryButton, secondaryButton } from "@/lib/ui";
import { EmailIcon, ItineraireIcon, ModifierIcon, TelephoneIcon } from "./icones";

// Les trois actions ont la même forme (cible de 44 px, texte + pictogramme) ;
// « Appeler » est la seule en vert plein : c'est le geste pour lequel on ouvre
// un carnet d'adresses (One Accent Rule : les actions secondaires restent
// bordées, aucune autre teinte).
const ACTION = "inline-flex min-h-11 min-w-[6.5rem] flex-1 items-center justify-center gap-2 !px-3 text-label";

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
  const aDesActions = Boolean(contact.telephone || contact.email || itineraire);
  // Le nom accessible du bouton reste « Modifier X » ; le détail (numéro,
  // adresse, note) est relu en description au lieu d'être masqué par l'aria-label.
  const idDetail = useId();
  const aDuDetail = Boolean(contact.telephone || lieu || contact.note);

  return (
    <li className="flex flex-col gap-3 rounded-row border border-line bg-surface p-3.5 shadow-card">
      <button
        type="button"
        onClick={onModifier}
        aria-label={`Modifier ${contact.nom}`}
        aria-describedby={aDuDetail ? idDetail : undefined}
        className="-m-1 flex min-w-0 flex-col gap-1 rounded-xl p-1 text-left transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
      >
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 break-words text-body font-semibold leading-snug text-ink">{contact.nom}</span>
          <span className="mt-0.5 flex shrink-0 items-center gap-2">
            {afficherRole && contact.role && <span className={pillTag}>{contact.role}</span>}
            <span className="text-ink-3">
              <ModifierIcon size={16} />
            </span>
          </span>
        </span>
        {aDuDetail && (
          <span id={idDetail} className="flex flex-col gap-1">
            {contact.telephone && <span className={metaText}>{contact.telephone}</span>}
            {lieu && <span className="text-small text-ink-2 text-pretty">{lieu}</span>}
            {contact.note && <span className="line-clamp-2 text-small text-ink-3 text-pretty">{contact.note}</span>}
          </span>
        )}
      </button>

      {aDesActions && (
        <div className="flex flex-wrap gap-2">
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
