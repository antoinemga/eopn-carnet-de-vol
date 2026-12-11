import { useRef, type PointerEvent } from 'react';
import { BASES, CARTE, FRANCE_PATH, VOISINS_PATH, type BaseAerienne } from '../geo/carte-data';
import { KM_PAR_NM } from '../geo/nav';
import './map.css';

export interface Pin {
  x: number;
  y: number;
  kind: 'mine' | 'target';
}

interface Props {
  /** Afficher les points de toutes les bases */
  dots?: boolean;
  /** Afficher les noms à côté des points */
  labels?: boolean;
  highlight?: string;
  route?: [string, string];
  selected?: string[];
  pins?: Pin[];
  /** Cercle de tolérance autour de la cible, en km */
  ring?: { x: number; y: number; r: number };
  onTap?: (x: number, y: number) => void;
  onBase?: (b: BaseAerienne) => void;
  /** Barre d'échelle de 100 NM */
  scale?: boolean;
  /** Flèche du nord */
  compass?: boolean;
  /** Étiquettes DÉP. et ARR. sur la route */
  tags?: boolean;
}

const byId = (id: string) => BASES.find((b) => b.id === id);
// Méridiens et parallèles tous les 2° sont inutiles ici : un quadrillage de 100 km, comme sur un plan.
const GRID = (() => {
  let d = '';
  for (let x = 100; x < CARTE.w; x += 100) d += `M${x} 0 V${CARTE.h} `;
  for (let y = 100; y < CARTE.h; y += 100) d += `M0 ${y} H${CARTE.w} `;
  return d;
})();

/** Carte de France en projection Lambert-93 (1 unité = 1 km), dessinée en vectoriel et embarquée. */
export function MapView({ dots = true, labels = false, highlight, route, selected = [], pins = [], ring, onTap, onBase, scale = true, compass = true, tags = true }: Props) {
  const svg = useRef<SVGSVGElement>(null);

  const tap = (e: PointerEvent<SVGSVGElement>) => {
    if (!onTap || !svg.current) return;
    const ctm = svg.current.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    onTap(p.x, p.y);
  };

  const a = route ? byId(route[0]) : undefined;
  const b = route ? byId(route[1]) : undefined;
  const scaleKm = 100 * KM_PAR_NM;

  return (
    <div className={`map${onTap ? ' tappable' : ''}`}>
      <svg ref={svg} viewBox={`0 0 ${CARTE.w} ${CARTE.h}`} preserveAspectRatio="xMidYMid meet" onPointerDown={tap} role={onTap ? 'application' : 'img'} aria-label="Carte de France des bases aériennes">
        <path className="map-grid" d={GRID} />
        <path className="map-voisins" d={VOISINS_PATH} />
        <path className="map-france draw" style={{ ['--len' as string]: 9000 }} d={FRANCE_PATH} />
        {a && b && (
          <g className="map-route">
            <line className="draw" style={{ ['--len' as string]: 1400 }} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            <circle cx={a.x} cy={a.y} r={11} className="map-route-a" />
            <path d={`M${b.x - 10} ${b.y} L${b.x} ${b.y - 10} L${b.x + 10} ${b.y} L${b.x} ${b.y + 10} Z`} className="map-route-b" />
            {tags && (
              <>
                <text x={a.x} y={a.y - 18} className="map-tag">DÉP.</text>
                <text x={b.x} y={b.y - 18} className="map-tag">ARR.</text>
              </>
            )}
          </g>
        )}
        {(dots || highlight || selected.length > 0) &&
          BASES.map((base) => {
            const hi = base.id === highlight;
            const sel = selected.includes(base.id);
            if (!dots && !hi && !sel) return null;
            return (
              <g
                key={base.id}
                className={`map-base${hi ? ' hi' : ''}${sel ? ' sel' : ''}${onBase ? ' clickable' : ''}`}
                onPointerDown={
                  onBase
                    ? (e) => {
                        e.stopPropagation();
                        onBase(base);
                      }
                    : undefined
                }
              >
                {onBase && <circle cx={base.x} cy={base.y} r={22} className="map-hit" />}
                {hi && <circle cx={base.x} cy={base.y} r={26} className="map-ping" />}
                <circle cx={base.x} cy={base.y} r={hi || sel ? 8 : 5.5} />
                {(labels || sel) && (
                  <text x={base.x + 12} y={base.y + 5} className="map-label">
                    {base.num} · {base.nom}
                  </text>
                )}
              </g>
            );
          })}
        {ring && <circle className="map-ring" cx={ring.x} cy={ring.y} r={ring.r} />}
        {pins.map((p, i) => (
          <g key={i} className={`map-pin ${p.kind}`}>
            <path d={`M${p.x - 12} ${p.y} H${p.x + 12} M${p.x} ${p.y - 12} V${p.y + 12}`} />
            <circle cx={p.x} cy={p.y} r={6} />
          </g>
        ))}
        {scale && (
          <g className="map-scale" transform={`translate(${CARTE.w - scaleKm - 40} ${CARTE.h - 40})`}>
            <path d={`M0 0 H${scaleKm} M0 -8 V8 M${scaleKm / 2} -5 V5 M${scaleKm} -8 V8`} />
            <text x={scaleKm / 2} y={-14}>100 NM · 185 km</text>
          </g>
        )}
        {compass && (
          <g className="map-north" transform="translate(50 60)">
            <path d="M0 -26 L8 4 L0 -2 L-8 4 Z" />
            <text y={24}>N</text>
          </g>
        )}
      </svg>
    </div>
  );
}
