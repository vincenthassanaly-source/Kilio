"use client";

import { useId, useState, type HTMLInputTypeAttribute } from "react";
import { creerContact, interpreterContact, modifierContact } from "@/app/actions/carnet-adresses";
import { runAction } from "@/lib/actions/runAction";
import {
  CONTACT_VIDE,
  LONGUEURS_MAX,
  LONGUEUR_MAX_PHRASE,
  nettoyerContact,
  versSaisie,
  type Contact,
  type ContactSaisie,
} from "@/lib/carnet-adresses/contacts";
import { dangerButton, errorText, input, label, primaryButton, secondaryButton, textButton } from "@/lib/ui";

type ChampTexte = {
  cle: Exclude<keyof ContactSaisie, "note">;
  libelle: string;
  type: HTMLInputTypeAttribute;
  inputMode?: "tel" | "email";
  autoComplete?: string;
};

// Nom, rôle puis les moyens de joindre la personne, du plus au moins utilisé.
const CHAMPS: readonly ChampTexte[] = [
  { cle: "nom", libelle: "Nom", type: "text", autoComplete: "off" },
  { cle: "role", libelle: "Rôle", type: "text", autoComplete: "off" },
  { cle: "telephone", libelle: "Téléphone", type: "tel", inputMode: "tel", autoComplete: "off" },
  { cle: "email", libelle: "E-mail", type: "email", inputMode: "email", autoComplete: "off" },
  { cle: "adresse", libelle: "Adresse", type: "text", autoComplete: "off" },
  { cle: "ville", libelle: "Ville", type: "text", autoComplete: "off" },
];

/**
 * Formulaire d'un contact (création ou modification), affiché dans une feuille.
 * À la création, une phrase libre pré-remplit la fiche : rien n'est écrit
 * tant que Vincent n'a pas touché « Ajouter ».
 */
export function ContactForm({
  contact,
  roles,
  onFerme,
  onEnregistre,
  onSupprimer,
}: {
  /** `null` : nouveau contact. */
  contact: Contact | null;
  /** Rôles déjà utilisés, proposés à la saisie. */
  roles: readonly string[];
  onFerme: () => void;
  onEnregistre: (contact: Contact) => void;
  onSupprimer: (contact: Contact) => void;
}) {
  const uid = useId();
  const [champs, setChamps] = useState<ContactSaisie>(contact ? versSaisie(contact) : CONTACT_VIDE);
  const [phrase, setPhrase] = useState("");
  const [lecture, setLecture] = useState(false);
  const [prerempli, setPrerempli] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurPhrase, setErreurPhrase] = useState<string | null>(null);

  const maj = (cle: keyof ContactSaisie, valeur: string) => setChamps((avant) => ({ ...avant, [cle]: valeur }));

  async function remplirDepuisPhrase() {
    const texte = phrase.trim();
    if (!texte || lecture) return;
    setLecture(true);
    setErreurPhrase(null);
    const resultat = await runAction(() => interpreterContact(texte), {
      silencieux: true,
      erreur: "Impossible de lire la phrase. Réessaie.",
    });
    setLecture(false);
    if (resultat.ok) {
      setChamps(resultat.data);
      setPrerempli(true);
    } else {
      setErreurPhrase(resultat.error);
    }
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (envoi) return;
    const propre = nettoyerContact(champs);
    if (!propre.ok) {
      setErreur(propre.erreur);
      return;
    }
    setEnvoi(true);
    setErreur(null);
    const resultat = await runAction(() => (contact ? modifierContact(contact.id, champs) : creerContact(champs)), {
      silencieux: true,
      erreur: contact ? "Le contact n'a pas pu être enregistré. Réessaie." : "Le contact n'a pas pu être ajouté. Réessaie.",
    });
    setEnvoi(false);
    if (resultat.ok) onEnregistre(resultat.data);
    else setErreur(resultat.error);
  }

  return (
    <div className="flex flex-col gap-4">
      {!contact && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${uid}-phrase`} className={label}>
            Décris le contact en une phrase
          </label>
          <div className="flex gap-2">
            <input
              id={`${uid}-phrase`}
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void remplirDepuisPhrase();
                }
              }}
              maxLength={LONGUEUR_MAX_PHRASE}
              placeholder="Kiné Marie Durand, 06 12 34 56 78, Martigues"
              autoComplete="off"
              enterKeyHint="go"
              className={`${input} min-w-0 flex-1`}
            />
            <button
              type="button"
              onClick={() => void remplirDepuisPhrase()}
              disabled={lecture || !phrase.trim()}
              className={`${secondaryButton} shrink-0 text-label`}
            >
              {lecture ? "Lecture…" : "Remplir"}
            </button>
          </div>
          {erreurPhrase && (
            <p role="alert" className={errorText}>
              {erreurPhrase}
            </p>
          )}
          {prerempli && (
            <p role="status" className="text-label text-ink-2 text-pretty">
              Fiche pré-remplie : vérifie-la avant de l&apos;ajouter.
            </p>
          )}
        </div>
      )}

      <form onSubmit={enregistrer} className="flex flex-col gap-3" noValidate>
        {CHAMPS.map((c) => (
          <div key={c.cle} className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-${c.cle}`} className={label}>
              {c.libelle}
            </label>
            <input
              id={`${uid}-${c.cle}`}
              type={c.type}
              inputMode={c.inputMode}
              autoComplete={c.autoComplete}
              value={champs[c.cle]}
              onChange={(e) => maj(c.cle, e.target.value)}
              maxLength={LONGUEURS_MAX[c.cle]}
              list={c.cle === "role" ? `${uid}-roles` : undefined}
              required={c.cle === "nom"}
              className={`${input} w-full`}
            />
          </div>
        ))}
        <datalist id={`${uid}-roles`}>
          {roles.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-note`} className={label}>
            Note
          </label>
          <textarea
            id={`${uid}-note`}
            value={champs.note}
            onChange={(e) => maj("note", e.target.value)}
            maxLength={LONGUEURS_MAX.note}
            rows={3}
            className={`${input} w-full resize-none`}
          />
        </div>

        {erreur && (
          <p role="alert" className={errorText}>
            {erreur}
          </p>
        )}

        <button type="submit" disabled={envoi} className={`${primaryButton} w-full`}>
          {contact ? "Enregistrer" : "Ajouter"}
        </button>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onFerme} className={textButton}>
            Annuler
          </button>
          {contact && (
            <button type="button" onClick={() => onSupprimer(contact)} className={dangerButton}>
              Supprimer
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
