import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";

// Le squelette reprend la structure réelle de la page (lien retour, quatre
// sections, même nombre de lignes, et pour chaque ligne la même forme :
// interrupteur, chevron ou contrôle segmenté, explication sous le titre) :
// le contenu prend sa place sans faire sauter l'écran à l'arrivée des réglages.
type Ligne = { action: "interrupteur" | "chevron" | "segments"; detail?: boolean };

const PREFERENCES: Ligne[] = [{ action: "chevron" }, { action: "segments" }];
const RAPPELS: Ligne[] = [
  { action: "interrupteur" },
  ...Array.from({ length: 5 }, (): Ligne => ({ action: "interrupteur", detail: true })),
];
const DONNEES: Ligne[] = [{ action: "interrupteur", detail: true }];

function SkeletonLigne({ ligne, premiere }: { ligne: Ligne; premiere: boolean }) {
  return (
    <div className={`flex flex-col gap-2 py-3.5 ${premiere ? "" : "border-t border-line"}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-xl" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        {ligne.action === "interrupteur" && <Skeleton className="h-[26px] w-11 rounded-full" />}
        {ligne.action === "chevron" && <Skeleton className="h-4 w-4 rounded-full" />}
      </div>
      {ligne.action === "segments" && <Skeleton className="h-[52px] w-full rounded-2xl" />}
      {/* Explication sous le titre (13 px, deux lignes), même retrait que ReglageDetail. */}
      {ligne.detail && (
        <div className="flex flex-col gap-1.5 pl-[42px]">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/5" />
        </div>
      )}
    </div>
  );
}

function SkeletonGroup({ lignes }: { lignes: Ligne[] }) {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="h-3.5 w-20" />
      <div className="rounded-card border border-line bg-surface px-4 shadow-card">
        {lignes.map((ligne, i) => (
          <SkeletonLigne key={i} ligne={ligne} premiere={i === 0} />
        ))}
      </div>
    </div>
  );
}

function SkeletonAstuces() {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="h-3.5 w-16" />
      <div className="rounded-card border border-line bg-surface px-4 shadow-card">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={`flex flex-col gap-1.5 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ReglagesLoading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <BackLink href="/plus">Plus</BackLink>
      <h1 className={screenTitle}>Réglages</h1>
      <SkeletonGroup lignes={PREFERENCES} />
      <SkeletonGroup lignes={RAPPELS} />
      <SkeletonGroup lignes={DONNEES} />
      <SkeletonAstuces />
    </div>
  );
}
