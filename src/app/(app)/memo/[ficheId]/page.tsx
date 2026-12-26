"use client";

import { use } from "react";
import { FicheView } from "./FicheView";

export default function FichePage({ params }: { params: Promise<{ ficheId: string }> }) {
  const { ficheId } = use(params);
  return <FicheView ficheId={ficheId} />;
}
