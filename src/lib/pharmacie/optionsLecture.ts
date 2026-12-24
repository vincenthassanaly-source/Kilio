// Options communes aux trois lectures du module, chacune avec sa copie locale.
//
// Par défaut, TanStack Query suspend une requête dès que le téléphone annonce une
// coupure : la fonction de lecture ne tournait jamais, donc la copie locale n'était
// pas relue et l'écran disait « Impossible de charger ». `always` la laisse tourner ;
// l'actualisation au retour du réseau, que ce mode désactive, est redemandée.
export const OPTIONS_LECTURE = { networkMode: "always", refetchOnReconnect: "always" } as const;
