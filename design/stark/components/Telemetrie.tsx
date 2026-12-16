// Télémétrie : de courtes lignes de journal en bas à gauche (« SÉANCE ENREGISTRÉE · 12 RÉPONSES »).
// Elles confirment une action système sans voler le regard : 4 s, puis elles s'effacent. Jamais pendant un chrono.

import { useEffect, useState } from 'react';

type Ton = 'info' | 'ok' | 'alerte';
interface Ligne {
  id: number;
  texte: string;
  ton: Ton;
}
const abonnes = new Set<(l: Ligne) => void>();
let n = 0;

/** Émettre une ligne de télémétrie depuis n'importe où. */
export function telemetrie(texte: string, ton: Ton = 'info') {
  const l = { id: ++n, texte, ton };
  abonnes.forEach((f) => f(l));
}

export function Telemetrie() {
  const [lignes, setLignes] = useState<Ligne[]>([]);
  useEffect(() => {
    const f = (l: Ligne) => {
      setLignes((ls) => [...ls.slice(-2), l]);
      setTimeout(() => setLignes((ls) => ls.filter((x) => x.id !== l.id)), 4000);
    };
    abonnes.add(f);
    return () => void abonnes.delete(f);
  }, []);
  return (
    <div className="telem" role="status" aria-live="polite">
      {lignes.map((l) => (
        <p key={l.id} className={`mono telem-l telem-${l.ton}`}>
          <span className="telem-h">{new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span> {l.texte}
        </p>
      ))}
    </div>
  );
}
