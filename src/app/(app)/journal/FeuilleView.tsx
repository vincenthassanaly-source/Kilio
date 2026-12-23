"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ajouterTexte,
  enregistrerApercu,
  enregistrerTranscription,
  getFeuille,
  transcrireFeuille,
  validerTranscription,
  type FeuilleVidage,
} from "@/app/actions/vidage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { dismissToast, showActionToast, showErrorToast, showToast } from "@/components/toast/toast-store";
import { TransitionLink } from "@/components/TransitionLink";
import { runAction } from "@/lib/actions/runAction";
import { genererApercu, genererTranches } from "@/lib/vidage/apercu";
import {
  ajouter,
  annuler,
  gommer,
  historiqueVide,
  peutAnnuler,
  peutRetablir,
  retablir,
  type Historique,
} from "@/lib/vidage/historique";
import {
  EVENEMENT_FEUILLE_EN_ATTENTE,
  EVENEMENT_FEUILLE_FUSIONNEE,
  choisirFeuille,
  compterFeuillesEnAttente,
  ecrireFeuilleLocale,
  fusionnerTraits,
  lireFeuilleLocale,
  memoriserFeuilleServeur,
  synchroniserFeuilles,
} from "@/lib/vidage/local";
import { HAUTEUR_MIN, hauteurRequise, type Epaisseur, type Trait } from "@/lib/vidage/traits";
import { errorText, eyebrow, ghostButton, linkButton, screenTitle } from "@/lib/ui";
import { BarreOutils } from "./BarreOutils";
import { ecrireBrouillonFenetre, lireBrouillon, lireBrouillonFenetre } from "./brouillonClavier";
import { FeuilleCanvas, type Outil } from "./FeuilleCanvas";
import { MenuFeuille } from "./MenuFeuille";
import { SaisieClavier } from "./SaisieClavier";
import {
  EVENEMENT_TEXTE_RESTAURE,
  annulerSuppressionTexte,
  suppressionTexteEnCours,
  supprimerTexteDuJour,
} from "./suppressionTexte";
import { TranscriptionDialog } from "./TranscriptionDialog";
import { BackLink } from "@/components/BackLink";

type Dialogue = "proposition" | "texte" | "effacer" | null;
type Mode = "stylo" | "clavier";

type Props = {
  jour: string;
  retour: { href: string; libelle: string };
  /** Minuit est passé, écran ouvert : cette feuille n'est plus celle du jour (voir FeuilleCourante). */
  onAujourdhui?: () => void;
};

type Lecture = { ok: true; feuille: FeuilleVidage } | { ok: false; error: string };
/** Où en est la lecture du serveur quand l'écran s'est ouvert sans elle. */
type EtatLecture = { nom: "ok" } | { nom: "attente" } | { nom: "echec"; message: string };

const CLE_DOIGT = "kilio:vidage-doigt";
// Au-delà, on affiche la feuille locale (ou vide) sans attendre le serveur.
const DELAI_SERVEUR_MS = 4_000;
// Pause d'écriture avant de régénérer l'aperçu image du calendrier.
const DELAI_APERCU_MS = 8_000;
const DELAI_ATTENTE_LONGUE_MS = 10_000;
// Nouvel essai quand le téléphone a refusé d'écrire la feuille.
const DELAI_REESSAI_LOCAL_MS = 3_000;

// Préférence « écrire aussi au doigt » : localStorage via useSyncExternalStore (jamais lue au
// rendu serveur), avec une copie en mémoire si le stockage est indisponible.
let doigtMemoire: boolean | null = null;
const ecouteursDoigt = new Set<() => void>();

function lireDoigt(): boolean {
  if (doigtMemoire !== null) return doigtMemoire;
  try {
    return localStorage.getItem(CLE_DOIGT) === "1";
  } catch {
    return false;
  }
}

function ecrireDoigt(valeur: boolean) {
  doigtMemoire = valeur;
  try {
    localStorage.setItem(CLE_DOIGT, valeur ? "1" : "0");
  } catch {
    // Préférence non mémorisée : valable jusqu'à la fermeture de l'application.
  }
  ecouteursDoigt.forEach((ecouteur) => ecouteur());
}

function abonnerDoigt(ecouteur: () => void) {
  ecouteursDoigt.add(ecouteur);
  return () => {
    ecouteursDoigt.delete(ecouteur);
  };
}

function libelleJour(jour: string): string {
  const texte = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${jour}T12:00:00Z`)
  );
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

async function lireServeur(jour: string): Promise<Lecture> {
  try {
    const resultat = await getFeuille(jour);
    return resultat.ok ? { ok: true, feuille: resultat.data } : { ok: false, error: resultat.error };
  } catch {
    return { ok: false, error: "Pas de réponse du serveur." };
  }
}

/** La lecture si elle arrive à temps, sinon null (elle continue et sera intégrée à son arrivée). */
async function attendreAuPlus(lecture: Promise<Lecture>, delaiMs: number): Promise<Lecture | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((resolve) => {
    minuteur = setTimeout(() => resolve(null), delaiMs);
  });
  try {
    return await Promise.race([lecture, limite]);
  } finally {
    clearTimeout(minuteur);
  }
}

/** Cette feuille-ci attend-elle encore son envoi ? (Un autre jour en attente ne la concerne pas.) */
async function attendEnvoi(jour: string): Promise<{ erreur?: string } | null> {
  const locale = await lireFeuilleLocale(jour);
  return locale?.a_envoyer === 1 ? { erreur: locale.erreur } : null;
}

/** Envoie l'aperçu une fois la feuille reçue par le serveur (sinon il n'y aurait rien à relier). */
async function envoyerApercu(jour: string, traits: Trait[]): Promise<void> {
  if (traits.length === 0 || !navigator.onLine) return;
  try {
    await synchroniserFeuilles();
    if (await attendEnvoi(jour)) return;
    const blob = await genererApercu(traits);
    if (!blob) return;
    const formData = new FormData();
    formData.set("apercu", new File([blob], `${jour}.png`, { type: "image/png" }));
    await enregistrerApercu(jour, formData);
  } catch {
    // L'aperçu n'est qu'une vignette : on réessaiera à la prochaine pause d'écriture.
  }
}

/**
 * Page du jour du Journal : écriture manuscrite, sauvegarde locale à chaque trait (la
 * synchronisation vers le serveur est faite par VidageSync). Des modifications
 * locales non envoyées priment toujours sur la version du serveur.
 */
export function FeuilleView({ jour, retour, onAujourdhui }: Props) {
  const [pret, setPret] = useState(false);
  const [historique, setHistorique] = useState<Historique>(() => historiqueVide());
  const [outil, setOutil] = useState<Outil>("stylo");
  const [epaisseur, setEpaisseur] = useState<Epaisseur>(2);
  const [enAttente, setEnAttente] = useState(0);
  // Attente d'envoi qui dure (> 10 s) : seule elle justifie d'en parler, la pause de 2 s avant
  // chaque envoi est normale.
  const [attenteLongue, setAttenteLongue] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue>(null);
  const [mode, setMode] = useState<Mode>(() => (lireBrouillon(jour) === "" ? "stylo" : "clavier"));
  // Texte du jour : transcriptions validées et notes tapées, avec leur heure. Indépendant de la
  // feuille, qui est vidée à chaque validation.
  const [transcription, setTranscription] = useState<string | null>(null);
  // Texte qui vient d'être lu par Gemini, en attente de validation (jamais enregistré avant).
  const [proposition, setProposition] = useState<string | null>(null);
  const [enTranscription, setEnTranscription] = useState(false);
  // Corrections reprises après un reverrouillage (voir brouillonClavier.ts).
  const [reprise, setReprise] = useState<string | null>(null);
  const [enregistrementTexte, setEnregistrementTexte] = useState(false);
  const [echecTexte, setEchecTexte] = useState(false);
  const [lecture, setLecture] = useState<EtatLecture>({ nom: "ok" });
  // Le téléphone n'a pas pu écrire la feuille (stockage plein ou fermé) : ne pas dire « Enregistré ».
  const [echecLocal, setEchecLocal] = useState(false);

  const derniersEcrits = useRef<Trait[] | null>(null);
  const traitsCourants = useRef<Trait[]>([]);
  const minuteurApercu = useRef<number | undefined>(undefined);
  const apercuAFaire = useRef(false);
  // Le serveur n'a pas répondu à l'ouverture et il n'y avait pas de copie locale : la feuille part
  // d'un état « inconnu ». Chaque écriture locale le dit, pour que l'envoi relise le serveur et
  // fusionne au lieu de l'écraser (audit C-1). Levé quand la fusion est intégrée à l'écran.
  const baseInconnue = useRef(false);
  // Rien n'a été écrit depuis l'ouverture sur une copie sûre : la version du serveur peut la remplacer.
  const remplacable = useRef(false);
  const texteConnu = useRef(false);
  const monte = useRef(true);
  const toastReprise = useRef<number | null>(null);

  const traits = historique.traits;
  const hauteur = useMemo(() => hauteurRequise(traits), [traits]);

  const ecritAuDoigt = useSyncExternalStore(abonnerDoigt, lireDoigt, () => false);

  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
      if (toastReprise.current !== null) dismissToast(toastReprise.current);
    };
  }, []);

  // Texte du jour lu sur le serveur. Une réponse tardive n'écrase pas un texte plus récent (note
  // ajoutée entre-temps), et un texte en cours de suppression ne réapparaît pas.
  const recevoirTexte = useCallback(
    (texte: string | null) => {
      if (texteConnu.current) return;
      texteConnu.current = true;
      const visible = suppressionTexteEnCours(jour) ? null : texte;
      setTranscription(visible);
      const brouillon = lireBrouillonFenetre(jour);
      if (visible !== null && brouillon?.mode === "texte" && brouillon.base === visible) {
        setReprise(brouillon.valeur);
        setDialogue((d) => d ?? "texte");
      }
    },
    [jour]
  );

  // Réponse du serveur arrivée après l'ouverture de l'écran (réseau lent, ou nouvel essai).
  const integrer = useCallback(
    (resultat: Lecture) => {
      if (!monte.current) return;
      if (!resultat.ok) {
        setLecture({ nom: "echec", message: resultat.error });
        return;
      }
      setLecture({ nom: "ok" });
      const { feuille } = resultat;
      recevoirTexte(feuille.transcription);
      if (remplacable.current) {
        remplacable.current = false;
        baseInconnue.current = false;
        derniersEcrits.current = feuille.traits;
        traitsCourants.current = feuille.traits;
        setHistorique(historiqueVide(feuille.traits));
        void memoriserFeuilleServeur(feuille);
      } else if (baseInconnue.current) {
        // Déjà écrit ici sans connaître le serveur : les deux se rejoignent, rien n'est retiré.
        baseInconnue.current = false;
        const fusionnes = fusionnerTraits(feuille.traits, traitsCourants.current);
        if (fusionnes.length !== traitsCourants.current.length) setHistorique(historiqueVide(fusionnes));
      }
    },
    [recevoirTexte]
  );

  const relire = useCallback(async () => {
    setLecture({ nom: "attente" });
    integrer(await lireServeur(jour));
  }, [integrer, jour]);

  // Lecture échouée : nouvel essai dès le retour du réseau.
  const lectureEchouee = lecture.nom === "echec";
  useEffect(() => {
    if (!lectureEchouee) return;
    const auRetour = () => void relire();
    window.addEventListener("online", auRetour);
    return () => window.removeEventListener("online", auRetour);
  }, [lectureEchouee, relire]);

  // « Annuler » la suppression du texte, même quand elle a été demandée avant de quitter l'écran.
  useEffect(() => {
    const surRestauration = (e: Event) => {
      const detail = (e as CustomEvent<{ jour: string; texte: string }>).detail;
      if (detail.jour === jour) setTranscription((courant) => courant ?? detail.texte);
    };
    window.addEventListener(EVENEMENT_TEXTE_RESTAURE, surRestauration);
    return () => window.removeEventListener(EVENEMENT_TEXTE_RESTAURE, surRestauration);
  }, [jour]);

  // Chargement : la copie locale non envoyée prime ; sinon le serveur, avec repli local. Le texte du
  // jour ne vit que sur le serveur : on le lit dans tous les cas.
  useEffect(() => {
    let annule = false;
    (async () => {
      const local = await lireFeuilleLocale(jour);
      const nonEnvoyee = local?.a_envoyer === 1;
      const enVol = lireServeur(jour);
      const reponse = nonEnvoyee ? null : await attendreAuPlus(enVol, DELAI_SERVEUR_MS);
      if (annule) return;
      const serveur = reponse?.ok ? reponse.feuille : null;
      if (serveur) void memoriserFeuilleServeur(serveur);
      const choix = choisirFeuille(local, serveur, HAUTEUR_MIN);
      derniersEcrits.current = choix.traits;
      traitsCourants.current = choix.traits;
      // « vide » = ni copie locale ni réponse du serveur (getFeuille répond `ok` même sans ligne).
      baseInconnue.current = choix.source === "vide" || (local?.a_envoyer === 1 && local.base_inconnue === 1);
      setHistorique(historiqueVide(choix.traits));
      remplacable.current = !serveur && !nonEnvoyee;
      if (serveur) recevoirTexte(serveur.transcription);
      else if (reponse) integrer(reponse);
      else {
        // Feuille locale affichée sans attendre : seul un vrai retard (4 s) mérite d'être dit.
        if (!nonEnvoyee) setLecture({ nom: "attente" });
        void enVol.then(integrer);
      }
      setPret(true);
      const brouillon = lireBrouillonFenetre(jour);
      if (brouillon?.mode === "proposition") {
        // Même feuille qu'au moment de la transcription : valider ne videra rien d'autre.
        if (brouillon.base === JSON.stringify(choix.traits)) {
          setProposition(brouillon.valeur);
          setDialogue("proposition");
        } else ecrireBrouillonFenetre(jour, null);
      }
      // À chaque ouverture : l'aperçu du calendrier se refait à partir des traits, donc
      // une vignette abîmée (ou d'une ancienne version) se répare en ouvrant la feuille.
      if (choix.traits.length > 0) void envoyerApercu(jour, choix.traits);
      // Module verrouillé, le serveur refuse les envois et la synchro de fond ne réessaie pas : on
      // relance ici, écran déverrouillé, pour les feuilles de tous les jours.
      else void synchroniserFeuilles().catch(() => undefined);
    })();
    return () => {
      annule = true;
    };
  }, [jour, integrer, recevoirTexte]);

  const enregistrerLocal = useCallback(async () => {
    const aEcrire = traitsCourants.current;
    try {
      await ecrireFeuilleLocale(jour, aEcrire, hauteurRequise(aEcrire), baseInconnue.current);
      if (monte.current && aEcrire === traitsCourants.current) setEchecLocal(false);
    } catch {
      if (monte.current) setEchecLocal(true);
    }
  }, [jour]);
  useEffect(() => {
    if (!echecLocal) return;
    const reessai = window.setInterval(() => void enregistrerLocal(), DELAI_REESSAI_LOCAL_MS);
    return () => window.clearInterval(reessai);
  }, [echecLocal, enregistrerLocal]);

  // Chaque modification est écrite sur le téléphone aussitôt ; VidageSync l'envoie après une pause.
  useEffect(() => {
    if (!pret || traits === derniersEcrits.current) return;
    derniersEcrits.current = traits;
    traitsCourants.current = traits;
    remplacable.current = false;
    void enregistrerLocal();
    apercuAFaire.current = true;
    window.clearTimeout(minuteurApercu.current);
    minuteurApercu.current = window.setTimeout(() => {
      apercuAFaire.current = false;
      void envoyerApercu(jour, traitsCourants.current);
    }, DELAI_APERCU_MS);
  }, [pret, traits, jour, enregistrerLocal]);

  // Fusion avec le serveur terminée (voir synchroniserFeuilles) : les traits qu'il contenait
  // rejoignent la feuille ouverte, qui ne part plus d'un état inconnu. Le trait en cours d'écriture
  // ou ajouté entre-temps est conservé (fusionnerTraits ne retire jamais rien).
  useEffect(() => {
    const surFusion = (e: Event) => {
      const detail = (e as CustomEvent<{ jour: string; traits: Trait[] }>).detail;
      if (!pret || detail.jour !== jour) return;
      baseInconnue.current = false;
      const fusionnes = fusionnerTraits(detail.traits, traitsCourants.current);
      if (fusionnes.length !== traitsCourants.current.length) setHistorique(historiqueVide(fusionnes));
    };
    window.addEventListener(EVENEMENT_FEUILLE_FUSIONNEE, surFusion);
    return () => window.removeEventListener(EVENEMENT_FEUILLE_FUSIONNEE, surFusion);
  }, [jour, pret]);

  // En quittant l'écran, l'aperçu en attente part tout de suite.
  useEffect(
    () => () => {
      window.clearTimeout(minuteurApercu.current);
      if (apercuAFaire.current) void envoyerApercu(jour, traitsCourants.current);
    },
    [jour]
  );

  // Indicateur d'envoi : relevé à chaque écriture, puis à intervalle régulier.
  useEffect(() => {
    let actif = true;
    let depuis: number | null = null;
    const relever = () =>
      void compterFeuillesEnAttente().then((n) => {
        if (!actif) return;
        setEnAttente(n);
        if (n === 0) depuis = null;
        else depuis ??= Date.now();
        setAttenteLongue(depuis !== null && Date.now() - depuis > DELAI_ATTENTE_LONGUE_MS);
      });
    relever();
    const intervalle = window.setInterval(relever, 2_500);
    window.addEventListener(EVENEMENT_FEUILLE_EN_ATTENTE, relever);
    return () => {
      actif = false;
      window.clearInterval(intervalle);
      window.removeEventListener(EVENEMENT_FEUILLE_EN_ATTENTE, relever);
    };
  }, []);

  // Connexion de l'appareil : « Gardé sur ton téléphone » ne s'affiche que hors ligne.
  useEffect(() => {
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener("online", maj);
    window.addEventListener("offline", maj);
    return () => {
      window.removeEventListener("online", maj);
      window.removeEventListener("offline", maj);
    };
  }, []);

  const surTrait = useCallback((trait: Trait) => setHistorique((h) => ajouter(h, trait)), []);
  const surGomme = useCallback((indices: number[]) => setHistorique((h) => gommer(h, indices)), []);

  // Effacer toute la feuille = gommer tous les traits : annulable (« Annuler ») tant que
  // l'écran reste ouvert, et la feuille vide est supprimée côté serveur par la synchro (le
  // texte du jour, lui, n'est jamais touché).
  function effacerFeuille() {
    setHistorique((h) => gommer(h, h.traits.map((_, indice) => indice)));
    setDialogue(null);
  }

  async function transcrire() {
    setEnTranscription(true);
    try {
      // La feuille doit d'abord être arrivée sur le serveur : c'est lui qui garde le texte.
      await synchroniserFeuilles();
      const attente = await attendEnvoi(jour);
      if (attente) {
        showErrorToast(attente.erreur ?? "La feuille n'est pas encore envoyée au serveur : vérifie ta connexion puis réessaie.");
        return;
      }
      // Lu après l'envoi : les traits écrits pendant l'attente du réseau sont transcrits aussi.
      const depart = traitsCourants.current;
      const tranches = await genererTranches(depart);
      if (!tranches) {
        showErrorToast("Il n'y a rien à transcrire : la feuille est vide.");
        return;
      }
      const formData = new FormData();
      tranches.blobs.forEach((blob, i) => formData.append("tranche", new File([blob], `tranche-${i + 1}.png`, { type: "image/png" })));
      const resultat = await runAction(() => transcrireFeuille(jour, formData), { erreur: "La transcription a échoué. Réessaie." });
      if (!resultat.ok) return;
      // Écrit pendant l'attente : le texte ne correspondrait plus à la feuille.
      if (traitsCourants.current !== depart) {
        showErrorToast("La feuille a changé pendant la transcription. Relance-la.");
        return;
      }
      ecrireBrouillonFenetre(jour, { mode: "proposition", valeur: resultat.data.texte, base: JSON.stringify(depart) });
      if (!monte.current) {
        showToast("Texte transcrit : il t'attend dans le Journal.");
        return;
      }
      setProposition(resultat.data.texte);
      setDialogue("proposition");
      showToast(tranches.tronquee ? "Texte transcrit. La feuille est longue : la fin n'a pas été lue." : "Texte transcrit");
    } catch {
      showErrorToast("La transcription a échoué. Réessaie.");
    } finally {
      setEnTranscription(false);
    }
  }

  function fermerProposition() {
    ecrireBrouillonFenetre(jour, null);
    setDialogue(null);
    setProposition(null);
  }

  // Fermer sans valider ne change rien : la feuille garde ses traits, le texte du jour reste tel quel.
  // Un toucher à côté de la fenêtre suffit à la fermer : « Reprendre » évite de tout retranscrire.
  function abandonnerProposition(texte: string) {
    const depart = traitsCourants.current;
    fermerProposition();
    toastReprise.current = showActionToast("Transcription non ajoutée", {
      label: "Reprendre",
      ariaLabel: "Reprendre le texte transcrit",
      onAction: () => {
        if (traitsCourants.current !== depart) {
          showErrorToast("La feuille a changé depuis. Relance la transcription.");
          return;
        }
        ecrireBrouillonFenetre(jour, { mode: "proposition", valeur: texte, base: JSON.stringify(depart) });
        setProposition(texte);
        setDialogue("proposition");
      },
    });
  }

  // Valider ajoute le texte au texte du jour puis vide la feuille, sans retour possible (pas
  // d'historique : le manuscrit n'est pas gardé).
  async function validerProposition(texte: string): Promise<boolean> {
    annulerSuppressionTexte(jour);
    const resultat = await runAction(() => validerTranscription(jour, texte), {
      erreur: "Le texte n'a pas pu être ajouté. Réessaie.",
    });
    if (!resultat.ok) return false;
    texteConnu.current = true;
    window.clearTimeout(minuteurApercu.current);
    apercuAFaire.current = false;
    setHistorique(historiqueVide());
    setTranscription(resultat.data.texte);
    fermerProposition();
    showToast("Texte ajouté à ta journée");
    return true;
  }

  // Note tapée au clavier : elle rejoint le texte du jour, la feuille n'est pas touchée.
  async function ajouterNote(texte: string): Promise<boolean> {
    annulerSuppressionTexte(jour);
    const resultat = await runAction(() => ajouterTexte(jour, texte), { erreur: "Le texte n'a pas pu être ajouté. Réessaie." });
    if (!resultat.ok) return false;
    texteConnu.current = true;
    setTranscription(resultat.data.texte);
    showToast("Texte ajouté à ta journée");
    return true;
  }

  function fermerFenetreTexte() {
    ecrireBrouillonFenetre(jour, null);
    setReprise(null);
    setEchecTexte(false);
    setDialogue(null);
  }

  // Fermer la fenêtre du texte du jour enregistre les corrections ; si l'enregistrement échoue, elle reste ouverte.
  async function fermerTexte(texte: string) {
    if (texte === transcription) {
      fermerFenetreTexte();
      return;
    }
    setEnregistrementTexte(true);
    const resultat = await runAction(() => enregistrerTranscription(jour, texte), {
      erreur: "Le texte n'a pas pu être enregistré. Réessaie.",
    });
    setEnregistrementTexte(false);
    if (!resultat.ok) {
      setEchecTexte(true);
      return;
    }
    const propre = texte.trim();
    setTranscription(propre === "" ? null : propre);
    fermerFenetreTexte();
    showToast(propre === "" ? "Texte supprimé" : "Texte enregistré");
  }

  // Suppression différée du texte du jour : il disparaît tout de suite, « Annuler »
  // le ramène pendant le délai du toast, le serveur n'est appelé qu'ensuite. Si du
  // texte est ajouté entre-temps (note, transcription), la suppression est annulée
  // d'office : elle emporterait aussi ce nouveau texte, qui rejoint l'ancien côté serveur.
  function supprimerTexte() {
    if (transcription === null) return;
    supprimerTexteDuJour(jour, transcription);
    setTranscription(null);
    fermerFenetreTexte();
  }

  const statut = enTranscription
    ? "Transcription en cours…"
    : echecLocal
      ? "Pas encore enregistré, garde Kilio ouvert"
      : enAttente > 0 && horsLigne
        ? "Gardé sur ton téléphone, envoi dès que le réseau revient"
        : enAttente > 0 && attenteLongue
          ? "Gardé sur ton téléphone, pas encore envoyé"
          : traits.length > 0
            ? "Enregistré"
            : "";

  // « Enregistré » est un état de fond : pas d'annonce vocale à chaque pause d'écriture.
  const statutTransitoire = statut === "Enregistré";

  return (
    <div className="flex flex-col gap-4">
      <BackLink href={retour.href}>{retour.libelle}</BackLink>

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className={screenTitle}>Journal</h1>
          {/* Statut sur la ligne de la date (« Jeudi 12 novembre · Enregistré ») :
              une ligne de moins au-dessus de la feuille, rien ne bouge quand il change. */}
          <p className={`${eyebrow} min-h-5`}>
            {libelleJour(jour)}
            <span role="status" aria-live={statutTransitoire ? "off" : "polite"} data-testid="vidage-statut">
              {mode === "stylo" && statut ? ` · ${statut}` : ""}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* Sur un jour ouvert depuis le Calendrier, le lien de retour y mène déjà : pas de second bouton. */}
          {retour.href !== "/journal/calendrier" && (
            <TransitionLink href="/journal/calendrier" className={`${ghostButton} inline-flex min-h-11 items-center`}>
              Calendrier
            </TransitionLink>
          )}
          <MenuFeuille
            aTexte={transcription !== null}
            enTranscription={enTranscription}
            peutEffacer={traits.length > 0}
            onVoirTexte={() => setDialogue("texte")}
            onEffacer={() => setDialogue("effacer")}
            doigt={mode === "stylo" ? { actif: ecritAuDoigt, onBasculer: () => ecrireDoigt(!ecritAuDoigt) } : undefined}
          />
        </div>
      </div>

      {onAujourdhui && (
        <p className="text-small leading-snug text-ink-2" role="status">
          Minuit est passé : tu es encore sur la feuille du {libelleJour(jour).toLowerCase()}.{" "}
          <button type="button" onClick={onAujourdhui} className={linkButton}>
            Passer à aujourd&apos;hui
          </button>
        </p>
      )}

      {lecture.nom === "attente" && (
        <p className="text-small leading-snug text-ink-2" role="status">
          Le serveur tarde à répondre. Tu peux déjà écrire : ce qu&apos;il contient s&apos;ajoutera à la feuille.
        </p>
      )}
      {lecture.nom === "echec" && (
        <div className="flex flex-col items-start gap-1">
          <p className={errorText} role="alert">
            Cette journée n&apos;a pas pu être relue. {lecture.message} Tu peux écrire : rien ne sera écrasé.
          </p>
          <button type="button" onClick={() => void relire()} className={`${linkButton} min-h-11`}>
            Réessayer
          </button>
        </div>
      )}

      <SegmentedControl
        ariaLabel="Mode d'écriture"
        className="self-start"
        options={[
          { value: "stylo", label: "Stylo" },
          { value: "clavier", label: "Clavier" },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === "clavier" ? (
        <SaisieClavier jour={jour} onAjouter={ajouterNote} />
      ) : pret ? (
        <FeuilleCanvas
          traits={traits}
          hauteur={hauteur}
          outil={outil}
          epaisseur={epaisseur}
          ecritAuDoigt={ecritAuDoigt}
          onTrait={surTrait}
          onGomme={surGomme}
        />
      ) : (
        <div aria-busy="true">
          <span className="sr-only" role="status">
            Chargement de la feuille…
          </span>
          <Skeleton className="h-[60vh] w-full rounded-card" />
        </div>
      )}

      <ConfirmDialog
        open={dialogue === "effacer"}
        titre="Effacer la feuille ?"
        confirmer="Effacer la feuille"
        onConfirm={effacerFeuille}
        onClose={() => setDialogue(null)}
      >
        <p>Tout ce que tu as écrit au stylo sur la feuille du {libelleJour(jour).toLowerCase()} sera retiré. Ton texte du jour est conservé.</p>
        <p>Tu pourras revenir en arrière avec « Annuler » tant que tu restes sur cet écran.</p>
      </ConfirmDialog>

      <TranscriptionDialog
        open={dialogue === "proposition" ? proposition !== null : dialogue === "texte" && transcription !== null}
        mode={dialogue === "proposition" ? "proposition" : "texte"}
        texte={(dialogue === "proposition" ? proposition : transcription) ?? ""}
        brouillon={dialogue === "texte" ? reprise : null}
        onModifier={(valeur) =>
          dialogue === "proposition"
            ? ecrireBrouillonFenetre(jour, { mode: "proposition", valeur, base: JSON.stringify(traitsCourants.current) })
            : ecrireBrouillonFenetre(jour, { mode: "texte", valeur, base: transcription ?? "" })
        }
        enregistrement={enregistrementTexte}
        echec={echecTexte}
        onAbandonner={fermerFenetreTexte}
        onFermer={(texte) => (dialogue === "proposition" ? abandonnerProposition(texte) : void fermerTexte(texte))}
        onValider={validerProposition}
        onSupprimer={supprimerTexte}
      />

      {mode === "stylo" && (
        <BarreOutils
          outil={outil}
          onOutil={setOutil}
          epaisseur={epaisseur}
          onEpaisseur={setEpaisseur}
          peutAnnuler={peutAnnuler(historique)}
          peutRetablir={peutRetablir(historique)}
          onAnnuler={() => setHistorique(annuler)}
          onRetablir={() => setHistorique(retablir)}
          peutTranscrire={traits.length > 0}
          enTranscription={enTranscription}
          onTranscrire={() => void transcrire()}
        />
      )}
    </div>
  );
}
