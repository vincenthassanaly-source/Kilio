"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { aujourdhuiParis } from "@/lib/date/paris";
import { rafraichirQuandJoignable } from "@/lib/rafraichissement";

/**
 * Un écran ouvert sans réseau vient de la copie du service worker : son
 * « aujourd'hui » est celui de la dernière visite. Au retour du réseau, ses
 * requêtes repartaient sur cette ancienne date, et une habitude cochée
 * s'enregistrait sur un jour passé. Si `today` n'est plus le jour courant, on
 * redemande l'écran au serveur dès qu'il répond. Ne rend rien.
 */
export function VerifierJour({ today }: { today: string }) {
  const router = useRouter();
  useEffect(() => {
    if (today === aujourdhuiParis()) return;
    return rafraichirQuandJoignable(() => router.refresh());
  }, [today, router]);
  return null;
}
