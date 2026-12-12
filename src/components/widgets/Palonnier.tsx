// Commande « palonnier » réutilisable : deux pédales que l'on maintient (pied gauche, pied droit).
// Clavier Q / M (comme la spec palonnier du fil Épreuves), zones tactiles sur téléphone.
// Le composant ne simule rien : il signale le pied enfoncé (-1, 0, +1) ; l'appelant intègre.

import { useEffect, useRef, useState } from 'react';
import './widgets.css';

export function Palonnier({ onPied, position, touches = true }: { onPied: (p: -1 | 0 | 1) => void; position?: number; touches?: boolean }) {
  const [pied, setPied] = useState<-1 | 0 | 1>(0);
  const cb = useRef(onPied);
  cb.current = onPied;
  const appuyer = (p: -1 | 0 | 1) => {
    setPied(p);
    cb.current(p);
  };

  useEffect(() => {
    if (!touches) return;
    const bas = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'q') appuyer(-1);
      else if (k === 'm') appuyer(1);
    };
    const haut = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'q' || k === 'm') appuyer(0);
    };
    window.addEventListener('keydown', bas);
    window.addEventListener('keyup', haut);
    return () => (window.removeEventListener('keydown', bas), window.removeEventListener('keyup', haut));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touches]);

  const pedale = (p: -1 | 1, label: string, touche: string) => (
    <button
      type="button"
      className={`palo-ped${pied === p ? ' on' : ''}`}
      onPointerDown={(e) => (e.preventDefault(), (e.target as HTMLElement).setPointerCapture?.(e.pointerId), appuyer(p))}
      onPointerUp={() => appuyer(0)}
      onPointerCancel={() => appuyer(0)}
      aria-label={label}
    >
      <span>{label}</span>
      <span className="mono muted">{touche}</span>
    </button>
  );

  return (
    <div className={`palo${position === undefined ? ' sans-pos' : ''}`}>
      {pedale(-1, 'Pied gauche', 'Q')}
      {position !== undefined && (
        <div className="palo-pos" aria-label="Position des palonniers">
          <span className="mono muted">PALONNIERS</span>
          <div className="palo-rail">
            <span className="palo-zero" />
            <span className="palo-curseur" style={{ left: `${50 + position * 50}%` }} />
          </div>
        </div>
      )}
      {pedale(1, 'Pied droit', 'M')}
    </div>
  );
}
