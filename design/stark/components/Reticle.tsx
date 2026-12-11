interface Props {
  /** Position en % du conteneur (relatif). */
  x: number;
  y: number;
  size?: number;
  label?: string;
  tone?: 'holo' | 'ok' | 'bad' | 'accent';
  /** Rejoue le verrouillage quand la clé change. */
  playKey?: string | number;
}

/** VERROUILLER. Quatre crochets qui se resserrent sur la cible puis se figent. */
export function Reticle({ x, y, size = 46, label, tone = 'holo', playKey }: Props) {
  return (
    <div key={playKey} className={`reticle reticle-${tone}`} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }} aria-hidden={!label}>
      <svg viewBox="0 0 48 48" width={size} height={size}>
        <path d="M2 14 V2 H14 M34 2 H46 V14 M46 34 V46 H34 M14 46 H2 V34" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx="24" cy="24" r="2.2" />
      </svg>
      {label && <span className="mono reticle-label">{label}</span>}
    </div>
  );
}
