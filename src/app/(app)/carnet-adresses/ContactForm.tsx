"use client";

import { useEffect, useId, useRef, useState, type HTMLInputTypeAttribute } from "react";
import { creerContact, interpreterContact, modifierContact } from "@/app/actions/carnet-adresses";
import { showErrorToast } from "@/components/toast/toast-store";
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

type Cle = keyof ContactSaisie;

type ChampTexte = {
  cle: Exclude<Cle, "note">;
  libelle: string;
  type: HTMLInputTypeAttribute;
  inputMode?: "text" | "tel" | "email";
  autoCapitalize: "words" | "sentences" | "none";
};

// Nom, rôle puis les moyens de joindre la personne, du plus au moins utilisé.
// Pas d'auto-remplissage du navigateur : ce sont les coordonnées d'un tiers,
// pas celles de Vincent (`autoComplete="off"` sur chaque champ).
const CHAMPS: readonly ChampTexte[] = [
  { cle: "nom", libelle: "Nom", type: "text", autoCapitalize: "words" },
  { cle: "role", libelle: "Rôle", type: "text", autoCapitalize: "sentences" },
  { cle: "telephone", libelle: "Téléphone", type: "tel", inputMode: "tel", autoCapitalize: "none" },
  { cle: "email", libelle: "E-mail", type: "email", inputMode: "email", autoCapitalize: "none" },
  { cle: "adresse", libelle: "Adresse", type: "text", autoCapitalize: "sentences" },
  { cle: "ville", libelle: "Ville", type: "text", autoCapitalize: "words" },
];

const ORDRE: readonly Cle[] = [...CHAMPS.map((c) => c.cle), "note"];

/**
 * Champ responsable du refus de `nettoyerContact`, pour afficher l'erreur
 * sous lui et y ramener le focus. On rejoue le nettoyage champ par champ
 * (fonction pure) plutôt que de deviner à partir du texte du message.
 */
function champEnErreur(champs: ContactSaisie): Cle | null {
  if (!nettoyerContact({ ...CONTACT_VIDE, nom: champs.nom }).ok) return "nom";
  for (const cle of ORDRE) {
    if (cle === "nom") continue;
    if (!nettoyerContact({ ...CONTACT_VIDE, nom: "x", [cle]: champs[cle] }).ok) return cle;
  }
  return null;
}

/**
 * Fiche après la lecture d'une phrase. Ce que Vincent a tapé lui-même et que la
 * phrase ne donne pas est gardé ; ce qui venait d'une lecture précédente est
 * remplacé (le numéro d'un autre contact ne doit pas rester), et un champ
 * modifié pendant la lecture n'est pas écrasé.
 */
function fusionnerLecture(actuels: ContactSaisie, auDepart: ContactSaisie, precedente: ContactSaisie, lue: ContactSaisie): ContactSaisie {
  const fiche = { ...lue };
  for (const cle of ORDRE) {
    const modifiePendant = actuels[cle] !== auDepart[cle];
    const saisiMain = actuels[cle] !== precedente[cle];
    if (modifiePendant || (!lue[cle] && saisiMain)) fiche[cle] = actuels[cle];
  }
  return fiche;
}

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
  /** Met la liste à jour ; appelé même si la feuille a été fermée pendant l'envoi. */
  onEnregistre: (contact: Contact) => void;
  onSupprimer: (contact: Contact) => void;
}) {
  const uid = useId();
  const refs = useRef<Partial<Record<Cle, HTMLInputElement | HTMLTextAreaElement | null>>>({});
  const [champs, setChamps] = useState<ContactSaisie>(contact ? versSaisie(contact) : CONTACT_VIDE);
  const [phrase, setPhrase] = useState("");
  const [lecture, setLecture] = useState(false);
  const [prerempli, setPrerempli] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  /** Erreur de saisie, affichée sous le champ concerné. */
  const [erreurChamp, setErreurChamp] = useState<{ cle: Cle; message: string } | null>(null);
  /** Erreur d'enregistrement (réseau, serveur), affichée près du bouton. */
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurPhrase, setErreurPhrase] = useState<string | null>(null);

  /** Fiche rendue par la dernière lecture de phrase. */
  const derniereLecture = useRef<ContactSaisie>(CONTACT_VIDE);
  /** Faux une fois la feuille fermée : un envoi peut encore être en cours. */
  const ouvert = useRef(true);
  useEffect(() => {
    ouvert.current = true;
    return () => {
      ouvert.current = false;
    };
  }, []);

  const idChamp = (cle: Cle) => `${uid}-${cle}`;
  const idErreur = (cle: Cle) => `${uid}-${cle}-erreur`;
  const idAide = `${uid}-aide`;

  const maj = (cle: Cle, valeur: string) => {
    setChamps((avant) => ({ ...avant, [cle]: valeur }));
    if (erreurChamp?.cle === cle) setErreurChamp(null);
  };

  /** Entrée dans un champ : passe au suivant au lieu d'envoyer une fiche à moitié remplie. */
  const versSuivant = (cle: Cle) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    refs.current[ORDRE[ORDRE.indexOf(cle) + 1]]?.focus();
  };

  async function remplirDepuisPhrase() {
    const texte = phrase.trim();
    if (!texte || lecture) return;
    const auDepart = champs;
    const precedente = derniereLecture.current;
    setLecture(true);
    setPrerempli(false);
    setErreurPhrase(null);
    const resultat = await runAction(() => interpreterContact(texte), {
      silencieux: true,
      erreur: "Impossible de lire la phrase. Réessaie.",
    });
    setLecture(false);
    if (resultat.ok) {
      const lue = resultat.data;
      derniereLecture.current = lue;
      setChamps((actuels) => fusionnerLecture(actuels, auDepart, precedente, lue));
      setErreurChamp(null);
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
      const cle = champEnErreur(champs);
      setErreur(null);
      if (cle) {
        setErreurChamp({ cle, message: propre.erreur });
        refs.current[cle]?.focus();
      } else {
        setErreur(propre.erreur);
      }
      return;
    }
    setEnvoi(true);
    setErreurChamp(null);
    setErreur(null);
    const resultat = await runAction(() => (contact ? modifierContact(contact.id, champs) : creerContact(champs)), {
      silencieux: true,
      erreur: contact ? "Le contact n'a pas pu être enregistré. Réessaie." : "Le contact n'a pas pu être ajouté. Réessaie.",
    });
    if (resultat.ok) onEnregistre(resultat.data);
    // Feuille fermée pendant l'envoi : l'échec serait perdu sans ce toast, et
    // `onFerme` refermerait une autre fiche ouverte entre-temps.
    if (!ouvert.current) {
      if (!resultat.ok) showErrorToast(resultat.error);
      return;
    }
    setEnvoi(false);
    if (resultat.ok) onFerme();
    else setErreur(resultat.error);
  }

  const messageErreur = (cle: Cle) =>
    erreurChamp?.cle === cle ? (
      <p id={idErreur(cle)} role="alert" className={`${errorText} text-pretty`}>
        {erreurChamp.message}
      </p>
    ) : null;

  const decritPar = (cle: Cle) =>
    [cle === "nom" ? idAide : null, erreurChamp?.cle === cle ? idErreur(cle) : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-4">
      {!contact && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${uid}-phrase`} className={label}>
            Décris le contact en une phrase
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={`${uid}-phrase`}
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void remplirDepuisPhrase();
                }
              }}
              maxLength={LONGUEUR_MAX_PHRASE}
              placeholder="Kiné Marie Durand, 06 12 34 56 78, Martigues"
              autoComplete="off"
              autoCapitalize="sentences"
              enterKeyHint="go"
              aria-invalid={erreurPhrase ? true : undefined}
              aria-describedby={erreurPhrase ? `${uid}-phrase-erreur` : undefined}
              className={`${input} min-w-[min(12rem,100%)] flex-1`}
            />
            <button
              type="button"
              onClick={() => void remplirDepuisPhrase()}
              disabled={lecture || !phrase.trim()}
              aria-busy={lecture || undefined}
              className={`${secondaryButton} shrink-0 text-label`}
            >
              {lecture ? "Lecture…" : "Remplir"}
            </button>
          </div>
          {erreurPhrase && (
            <p id={`${uid}-phrase-erreur`} role="alert" className={`${errorText} text-pretty`}>
              {erreurPhrase}
            </p>
          )}
          {/* Toujours présent : une zone `status` créée en même temps que son texte n'est pas toujours lue. */}
          <p role="status" className={prerempli ? "text-label text-ink-2 text-pretty" : "sr-only"}>
            {prerempli ? "Fiche pré-remplie : vérifie-la avant de l'ajouter." : ""}
          </p>
        </div>
      )}

      <form
        onSubmit={enregistrer}
        className={`flex flex-col gap-3 ${contact ? "" : "border-t border-line pt-4"}`}
        aria-busy={envoi || undefined}
        noValidate
      >
        <p id={idAide} className="text-small text-ink-2 text-pretty">
          Seul le nom est obligatoire.
        </p>

        {CHAMPS.map((c) => (
          <div key={c.cle} className="flex flex-col gap-1.5">
            <label htmlFor={idChamp(c.cle)} className={label}>
              {c.libelle}
            </label>
            <input
              ref={(el) => {
                refs.current[c.cle] = el;
              }}
              id={idChamp(c.cle)}
              type={c.type}
              inputMode={c.inputMode}
              autoComplete="off"
              autoCapitalize={c.autoCapitalize}
              autoCorrect={c.autoCapitalize === "none" ? "off" : undefined}
              spellCheck={c.autoCapitalize === "none" || c.cle === "nom" ? false : undefined}
              enterKeyHint="next"
              onKeyDown={versSuivant(c.cle)}
              value={champs[c.cle]}
              onChange={(e) => maj(c.cle, e.target.value)}
              maxLength={LONGUEURS_MAX[c.cle]}
              list={c.cle === "role" ? `${uid}-roles` : undefined}
              required={c.cle === "nom"}
              aria-invalid={erreurChamp?.cle === c.cle ? true : undefined}
              aria-describedby={decritPar(c.cle)}
              className={`${input} w-full`}
            />
            {messageErreur(c.cle)}
          </div>
        ))}
        <datalist id={`${uid}-roles`}>
          {roles.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={idChamp("note")} className={label}>
            Note
          </label>
          <textarea
            ref={(el) => {
              refs.current.note = el;
            }}
            id={idChamp("note")}
            value={champs.note}
            onChange={(e) => maj("note", e.target.value)}
            maxLength={LONGUEURS_MAX.note}
            rows={3}
            autoCapitalize="sentences"
            aria-invalid={erreurChamp?.cle === "note" ? true : undefined}
            aria-describedby={decritPar("note")}
            className={`${input} w-full resize-none`}
          />
          {messageErreur("note")}
        </div>

        {erreur && (
          <p role="alert" className={`${errorText} text-pretty`}>
            {erreur}
          </p>
        )}

        <button type="submit" disabled={envoi} aria-busy={envoi || undefined} className={`${primaryButton} mt-1 w-full`}>
          {envoi ? (contact ? "Enregistrement…" : "Ajout…") : contact ? "Enregistrer" : "Ajouter"}
        </button>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onFerme} className={textButton}>
            Annuler
          </button>
          {contact && (
            <button type="button" onClick={() => onSupprimer(contact)} disabled={envoi} className={dangerButton}>
              Supprimer
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
