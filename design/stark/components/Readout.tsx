// Relevé chiffré qui « roule » jusqu'à sa valeur (400 ms), comme un compteur d'instrument.
// Seulement quand la valeur change ou apparaît ; jamais en boucle, jamais pendant un chrono (passer `fige`).

import { useEffect, useRef, useState } from 'react';

interface Props {
  valeur: number;
  /** Formatage final (unités, décimales). Par défaut : entier à la française. */
  format?: (v: number) => string;
  duree?: number;
  fige?: boolean;
  className?: string;
}

export function Readout({ valeur, format = (v) => Math.round(v).toLocaleString('fr-FR'), duree = 420, fige = false, className = '' }: Props) {
  const reduit = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [v, setV] = useState(fige || reduit ? valeur : 0);
  const depuis = useRef(fige || reduit ? valeur : 0);
  useEffect(() => {
    if (fige || reduit) {
      setV(valeur);
      return;
    }
    const a = depuis.current;
    const t0 = performance.now();
    let raf = 0;
    const pas = (t: number) => {
      const k = Math.min(1, (t - t0) / duree);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (valeur - a) * e);
      if (k < 1) raf = requestAnimationFrame(pas);
      else depuis.current = valeur;
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [valeur, duree, fige, reduit]);
  return (
    <span className={`mono readout-roll ${className}`} aria-label={format(valeur)}>
      <span aria-hidden="true">{format(v)}</span>
    </span>
  );
}
