// Repris du terrain d’essai du fil Design (design/playground/components/Stick.tsx).
import { useRef, useState, type PointerEvent } from 'react';

/**
 * Manche tactile : on tire le pommeau, il revient au neutre quand on lâche.
 * Convention d'un vrai manche : pommeau poussé (haut de l'écran) = piqué.
 * onMove(nx, ny) : nx positif = à droite ; ny positif = piqué.
 */
export function Stick({ onMove, size = 132 }: { onMove: (nx: number, ny: number) => void; size?: number }) {
  const pad = useRef<HTMLDivElement>(null);
  const [p, setP] = useState({ x: 0, y: 0 });
  const [actif, setActif] = useState(false);

  const lire = (e: PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    let y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    const d = Math.hypot(x, y);
    if (d > 1) {
      x /= d;
      y /= d;
    }
    setP({ x, y });
    onMove(x, -y);
  };

  const lacher = () => {
    setActif(false);
    setP({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      ref={pad}
      className={`stick${actif ? ' on' : ''}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label="Manche : tire le pommeau, il revient au neutre quand tu lâches"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setActif(true);
        lire(e);
      }}
      onPointerMove={(e) => actif && lire(e)}
      onPointerUp={lacher}
      onPointerCancel={lacher}
    >
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="46" className="stick-ring" />
        <circle r="23" className="stick-ring faint" />
        <path d="M-46 0 H46 M0 -46 V46" className="stick-cross" />
        <text y="-36" className="stick-l">PIQUÉ</text>
        <text y="41" className="stick-l">CABRÉ</text>
        <line x1="0" y1="0" x2={p.x * 40} y2={p.y * 40} className="stick-shaft" />
        <circle cx={p.x * 40} cy={p.y * 40} r="11" className="stick-knob" />
      </svg>
    </div>
  );
}
