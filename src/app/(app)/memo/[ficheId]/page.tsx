"use client";

import { use } from "react";
import { BackLink } from "@/components/BackLink";
import { FicheView } from "./FicheView";

export default function FichePage({ params }: { params: Promise<{ ficheId: string }> }) {
  const { ficheId } = use(params);
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/memo">Mémo</BackLink>
      <FicheView ficheId={ficheId} />
    </div>
  );
}
