// Pictogrammes du Carnet d'adresses : même trait que le registre de navigation
// (24×24, 1.8, extrémités arrondies), à la taille d'un bouton compact.
type Props = { size?: number };

function Svg({ size = 18, children }: Props & { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function TelephoneIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M5.5 4h3.2l1.6 4-2 1.4a11 11 0 0 0 5.3 5.3l1.4-2 4 1.6v3.2a1.5 1.5 0 0 1-1.6 1.5C10.6 18.5 5.5 13.4 4 5.6A1.5 1.5 0 0 1 5.5 4z" />
    </Svg>
  );
}

export function EmailIcon(props: Props) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="m4.5 7.5 7.5 6 7.5-6" />
    </Svg>
  );
}

export function ItineraireIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M12 20.5s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z" />
      <circle cx="12" cy="10.5" r="2.2" />
    </Svg>
  );
}

// Crayon discret à côté du nom : signale que toucher la fiche ouvre sa modification.
export function ModifierIcon(props: Props) {
  return (
    <Svg {...props}>
      <path d="M14.5 5.5 18.5 9.5" />
      <path d="M4.5 19.5 5.3 15.6 15.9 5a1.9 1.9 0 0 1 2.7 0l.4.4a1.9 1.9 0 0 1 0 2.7L8.4 18.7z" />
    </Svg>
  );
}

export function RechercheIcon(props: Props) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </Svg>
  );
}
