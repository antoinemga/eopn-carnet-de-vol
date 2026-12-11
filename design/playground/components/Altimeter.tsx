import type { CSSProperties } from 'react';

// Altimètre à trois aiguilles, dessiné en 6 couches empilées.
// À plat, c'est un instrument normal ; éclaté, les couches se séparent en 3D.
// Conventions : FAA, Pilot's Handbook of Aeronautical Knowledge, chap. 8 « Flight Instruments ».

export interface Couche {
  id: string;
  nom: string;
  court: string;
  role: string;
  piege?: string;
}

export const COUCHES: Couche[] = [
  {
    id: 'boitier',
    nom: 'Boîtier étanche et prise statique',
    court: 'Boîtier',
    role: "Le boîtier est relié à la prise statique de l'avion : l'air qu'il contient est à la pression extérieure du moment. Le bouton de calage est sur sa face avant.",
    piege: "Prise statique bouchée (givre) : l'altitude indiquée se fige. Pas une panne de l'aiguille.",
  },
  {
    id: 'capsules',
    nom: 'Capsules anéroïdes',
    court: 'Capsules',
    role: "Des capsules métalliques scellées. Quand on monte, la pression baisse : elles gonflent. Quand on descend, elles se tassent. Un mécanisme transforme ce mouvement en rotation des aiguilles.",
    piege: "L'altimètre ne mesure pas une hauteur : il mesure une pression et la traduit en altitude.",
  },
  {
    id: 'cadran',
    nom: 'Cadran et fenêtre de calage',
    court: 'Cadran',
    role: 'Chiffres de 0 à 9, cinq graduations entre deux chiffres. La fenêtre de calage (dite de Kollsman) affiche la pression de référence choisie par le pilote, ici en hectopascals.',
  },
  {
    id: 'a10000',
    nom: 'Aiguille des 10 000 ft',
    court: '10 000 ft',
    role: "Fine, avec un triangle à la pointe, au bord du cadran. Un tour complet = 100 000 ft : elle bouge à peine. Lis-la en premier.",
    piege: "C'est celle qu'on oublie : à 6 300 ft, son triangle est encore entre 0 et 1.",
  },
  {
    id: 'a1000',
    nom: 'Aiguille des 1 000 ft',
    court: '1 000 ft',
    role: 'Courte et large. Un tour complet = 10 000 ft. Lis-la en deuxième.',
    piege: "Piège n° 1 : la confondre avec la longue. 6 300 ft devient alors 3 600 ft.",
  },
  {
    id: 'a100',
    nom: 'Aiguille des 100 ft',
    court: '100 ft',
    role: 'La plus longue. Un tour complet = 1 000 ft. Elle bouge le plus vite : lis-la en dernier.',
  },
];

const C = 120;
const f = (n: number) => Math.round(n * 10) / 10;
const pt = (a: number, r: number): [number, number] => {
  const t = (a * Math.PI) / 180;
  return [f(C + r * Math.sin(t)), f(C - r * Math.cos(t))];
};
const line = (a: number, r1: number, r2: number) => {
  const p = pt(a, r1);
  const q = pt(a, r2);
  return `M${p[0]} ${p[1]} L${q[0]} ${q[1]}`;
};

const TICKS = (() => {
  let minor = '';
  let major = '';
  for (let i = 0; i < 50; i++) {
    if (i % 5 === 0) major += line(i * 7.2, 99, 85);
    else minor += line(i * 7.2, 99, 92);
  }
  return { minor, major };
})();
const NUMS = Array.from({ length: 10 }, (_, i) => {
  const [x, y] = pt(i * 36, 73);
  return { i, x, y };
});

interface Props {
  alt: number;
  calage?: number;
  exploded?: boolean;
  selected?: number | null;
  onSelect?: (i: number) => void;
  size?: number | string;
  /** Rotation lente « vitrine » (Ouverture). */
  spin?: boolean;
  className?: string;
  label?: string;
}

const rot = (a: number): CSSProperties => ({ transform: `rotate(${f(a)}deg)` });

export function Altimeter({ alt, calage = 1013, exploded = false, selected = null, onSelect, size = 340, spin = false, className = '', label }: Props) {
  const a100 = ((alt % 1000) / 1000) * 360;
  const a1000 = ((alt % 10000) / 10000) * 360;
  const a10000 = (alt / 100000) * 360;
  const sel = (i: number) => (selected === null ? '' : selected === i ? ' is-sel' : ' is-dim');
  const tag = (i: number) =>
    exploded && (
      <g className="alti-tag">
        <circle cx={pt(300, 128)[0]} cy={pt(300, 128)[1]} r="9" />
        <text x={pt(300, 128)[0]} y={pt(300, 128)[1] + 3.6} textAnchor="middle">
          {i + 1}
        </text>
      </g>
    );
  const plate = <circle className="alti-plate" cx={C} cy={C} r="119" />;
  const layer = (i: number, body: React.ReactNode) => (
    <svg
      key={i}
      className={`alti-layer${sel(i)}`}
      viewBox="0 0 240 240"
      style={{ ['--i' as string]: i }}
      onClick={onSelect ? () => onSelect(i) : undefined}
      aria-hidden="true"
    >
      {exploded && plate}
      {body}
      {tag(i)}
    </svg>
  );
  return (
    <div
      className={`alti${exploded ? ' exploded' : ''}${spin ? ' spin' : ''}${onSelect ? ' pickable' : ''} ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `Altimètre : ${Math.round(alt)} pieds, calage ${calage} hectopascals`}
    >
      <div className="alti-stack">
        <div className="alti-rot">
        {layer(
          0,
          <>
            <defs>
              <radialGradient id="alti-bz" cx="0.35" cy="0.3" r="0.9">
                <stop offset="0" stopColor="#50545B" />
                <stop offset="1" stopColor="#0E0F11" />
              </radialGradient>
            </defs>
            <circle cx={C} cy={C} r="118" fill="url(#alti-bz)" />
            <circle cx={C} cy={C} r="104" fill="#0A0A0B" stroke="#000" strokeWidth="2" />
            <circle cx={pt(225, 112)[0]} cy={pt(225, 112)[1]} r="11" fill="#2A2C30" stroke="#000" />
            <path d={`M${pt(225, 112)[0] - 6} ${pt(225, 112)[1]} h12 M${pt(225, 112)[0]} ${pt(225, 112)[1] - 6} v12`} stroke="#777" strokeWidth="1.2" />
          </>,
        )}
        {layer(
          1,
          <g className="alti-caps" fill="none">
            {[62, 54, 46, 38].map((r) => (
              <circle key={r} cx={C} cy={C} r={r} strokeDasharray="3 2.4" />
            ))}
            <circle cx={C} cy={C} r="70" strokeWidth="2.4" />
            <path d={`M${C} ${C} L${pt(150, 88)[0]} ${pt(150, 88)[1]}`} strokeWidth="2" />
            <circle cx={pt(150, 88)[0]} cy={pt(150, 88)[1]} r="7" strokeWidth="1.6" />
          </g>,
        )}
        {layer(
          2,
          <>
            <path d={TICKS.minor} stroke="#fff" strokeWidth="1.3" />
            <path d={TICKS.major} stroke="#fff" strokeWidth="3" />
            <g fill="#fff" fontFamily="Jost, sans-serif" fontWeight="700" fontSize="21" textAnchor="middle">
              {NUMS.map((n) => (
                <text key={n.i} x={n.x} y={n.y + 7.5}>
                  {n.i}
                </text>
              ))}
            </g>
            <text x={C} y={92} fill="#fff" fontFamily="Jost, sans-serif" fontWeight="600" fontSize="10" letterSpacing="1.5" textAnchor="middle">
              ALT
            </text>
            <text x={C} y={160} fill="#bbb" fontFamily="Jost, sans-serif" fontWeight="500" fontSize="7.5" letterSpacing="1" textAnchor="middle">
              100 FEET
            </text>
            <rect x="140" y="110" width="40" height="20" fill="#111" stroke="#666" strokeWidth="1" />
            <text x="160" y="124.5" fill="#fff" fontFamily="IBM Plex Mono, monospace" fontSize="12.5" textAnchor="middle">
              {Math.round(calage)}
            </text>
            <text x="160" y="139" fill="#999" fontFamily="Jost, sans-serif" fontSize="6.5" letterSpacing="1" textAnchor="middle">
              hPa
            </text>
          </>,
        )}
        {layer(
          3,
          <g className="alti-needle" style={rot(a10000)}>
            <path d={`M${C} ${C} L${C} ${C - 88}`} stroke="#fff" strokeWidth="1.6" />
            <path d={`M${C - 6} ${C - 100} L${C + 6} ${C - 100} L${C} ${C - 88} Z`} fill="#fff" stroke="#000" strokeWidth=".6" />
          </g>,
        )}
        {layer(
          4,
          <g className="alti-needle" style={rot(a1000)}>
            <path d={`M${C - 5.5} ${C + 8} L${C - 4.5} ${C - 40} L${C} ${C - 54} L${C + 4.5} ${C - 40} L${C + 5.5} ${C + 8} Z`} fill="#fff" stroke="#000" strokeWidth=".8" />
          </g>,
        )}
        {layer(
          5,
          <>
            <g className="alti-needle" style={rot(a100)}>
              <path d={`M${C - 2.6} ${C + 20} L${C - 2} ${C - 70} L${C} ${C - 92} L${C + 2} ${C - 70} L${C + 2.6} ${C + 20} Z`} fill="#fff" stroke="#000" strokeWidth=".8" />
            </g>
            <circle cx={C} cy={C} r="7" fill="#1a1b1e" stroke="#000" />
          </>,
        )}
        </div>
      </div>
    </div>
  );
}
