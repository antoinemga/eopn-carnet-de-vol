// Cadran fantôme : le tableau complet s'allume un court instant puis s'éteint ; la question n'arrive qu'après.
// Les aiguilles sont posées d'emblée (pas d'animation) : tout le temps d'affichage sert à lire.

import { useEffect, useRef, useState } from 'react';
import type { FlightState } from '../gen/instruments';
import { Panel } from './Panel';

export function FlashPanel({ st, flashS, onEteint }: { st: FlightState; flashS: number; onEteint: () => void }) {
  const [phase, setPhase] = useState<'pret' | 'on' | 'off'>('pret');
  const cb = useRef(onEteint);
  cb.current = onEteint;
  useEffect(() => {
    const t1 = setTimeout(() => setPhase('on'), 700);
    const t2 = setTimeout(() => {
      setPhase('off');
      cb.current();
    }, 700 + flashS * 1000);
    return () => (clearTimeout(t1), clearTimeout(t2));
  }, [flashS]);
  return (
    <div className={`flash-panel ${phase}`}>
      <Panel st={st} animate={false} />
      <div className="flash-voile mono" aria-live="polite">
        {phase === 'pret' ? 'REGARDE LE TABLEAU' : phase === 'off' ? 'TABLEAU ÉTEINT' : ''}
      </div>
      {phase === 'on' && <span className="flash-jauge" style={{ animationDuration: `${flashS}s` }} />}
    </div>
  );
}
