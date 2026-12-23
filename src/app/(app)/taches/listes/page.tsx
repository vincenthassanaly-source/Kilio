import type { Metadata } from "next";
import { connection } from "next/server";
import { getComptesTachesParListe, getListes, getTags } from "@/app/actions/taches";
import { screenTitle, sectionTitle } from "@/lib/ui";
import { AddListeToggle } from "./AddListeToggle";
import { ListesManager } from "./ListesManager";
import { AddTagToggle } from "./AddTagToggle";
import { TagsManager } from "./TagsManager";
import { BackLink } from "@/components/BackLink";

export const metadata: Metadata = { title: "Listes & tags" };

export default async function ListesTachesPage() {
  await connection();
  const [listes, tags, comptes] = await Promise.all([getListes(), getTags(), getComptesTachesParListe()]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <BackLink href="/taches">Tâches</BackLink>
        <h1 className={screenTitle}>Listes &amp; tags</h1>
      </div>

      <div className="flex flex-col gap-2.5">
        <h2 className={sectionTitle}>Listes</h2>
        <AddListeToggle />
        <ListesManager listes={listes} comptes={comptes} />
      </div>

      <div className="flex flex-col gap-2.5">
        <h2 className={sectionTitle}>Tags</h2>
        <AddTagToggle />
        <TagsManager tags={tags} />
      </div>
    </div>
  );
}
