// Options communes aux lectures du module.
//
// Par défaut, TanStack Query suspend une requête dès que le téléphone annonce une
// coupure : l'écran restait sur ses blocs gris, sans un mot ni « Réessayer ».
// `always` laisse la lecture échouer (message en clair) ; la relecture au retour du
// réseau, que ce mode désactive, est redemandée.
export const OPTIONS_LECTURE = { networkMode: "always", refetchOnReconnect: "always" } as const;
