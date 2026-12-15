import { TransitionLink } from "@/components/TransitionLink";
import { AxeBarre } from "./AxeBarre";
import { calculerProfil, sujetsACreuser, trouverTensions, type IdeePourProfil } from "@/lib/opinions/profil";
import { AXES, LIBELLE_THEME } from "@/lib/opinions/types";
import { card, cardTight, emptyState, pillTag, sectionTitle } from "@/lib/ui";
import { anneau } from "./styles";

export function ProfilView({ idees }: { idees: readonly IdeePourProfil[] }) {
  const profil = calculerProfil(idees);
  const nombreValidees = idees.filter((i) => i.statut === "validee").length;
  const tensions = trouverTensions(idees);
  const sujets = sujetsACreuser(idees);

  if (nombreValidees === 0) {
    return (
      <p className={emptyState}>
        Ton profil se dessine à partir des idées <strong className="font-semibold text-ink">validées</strong>. Note une
        idée, choisis son thème, place-la sur les axes puis valide-la.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col gap-4`} aria-labelledby="profil-positions">
        <div className="flex flex-col gap-1">
          <h2 id="profil-positions" className={sectionTitle}>
            Tes positions
          </h2>
          <p className="text-caption tabular-nums text-ink-3">
            {nombreValidees} idée{nombreValidees > 1 ? "s" : ""} validée{nombreValidees > 1 ? "s" : ""}. Chaque barre va
            d&apos;un pôle à l&apos;autre ; une idée certaine pèse plus qu&apos;une hésitation.
          </p>
        </div>
        <ul className="flex flex-col gap-5">
          {profil.map((p) => (
            <AxeBarre key={p.axe.id} profil={p} />
          ))}
        </ul>
      </section>

      {tensions.length > 0 && (
        <section className="flex flex-col gap-2.5" aria-labelledby="profil-tensions">
          <div className="flex flex-col gap-1">
            <h2 id="profil-tensions" className={sectionTitle}>
              Tensions à examiner
            </h2>
            <p className="text-caption text-ink-3">
              Deux idées validées d&apos;un même thème qui s&apos;opposent sur un axe : contradiction, ou nuance assumée ?
            </p>
          </div>
          <ul className="flex flex-col gap-2.5">
            {tensions.map((t) => (
              <li key={`${t.a.id}-${t.b.id}-${t.axe}`} className={`${cardTight} flex flex-col gap-2`}>
                <p className="flex flex-wrap gap-1.5">
                  <span className={pillTag}>{LIBELLE_THEME[t.theme]}</span>
                  <span className={pillTag}>{AXES.find((a) => a.id === t.axe)?.label}</span>
                </p>
                {[t.a, t.b].map((idee) => (
                  <TransitionLink
                    key={idee.id}
                    href={`/opinions/${idee.id}`}
                    className={`flex min-h-11 items-center rounded-lg text-body leading-snug text-ink [overflow-wrap:anywhere] underline-offset-2 hover:underline ${anneau}`}
                  >
                    « {idee.position} »
                  </TransitionLink>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sujets.length > 0 && (
        <section className={`${card} flex flex-col gap-3`} aria-labelledby="profil-sujets">
          <div className="flex flex-col gap-1">
            <h2 id="profil-sujets" className={sectionTitle}>
              Sujets à creuser
            </h2>
            <p className="text-caption text-ink-3">Des thèmes sur lesquels tu n&apos;as encore validé aucune idée.</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {sujets.map((s) => (
              <li key={s.theme} className={`${pillTag} tabular-nums`}>
                {LIBELLE_THEME[s.theme]}
                {s.brouillons > 0 && ` · ${s.brouillons} brouillon${s.brouillons > 1 ? "s" : ""}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
