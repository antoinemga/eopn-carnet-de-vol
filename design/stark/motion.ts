// Grammaire de mouvement « Stark » : cinq verbes, pas un de plus.
//   TRACER     le plan se dessine (stroke-dashoffset)        --t-draw
//   PROJETER   un panneau holo se déplie depuis sa source     --t-slow
//   VERROUILLER un réticule se resserre sur une cible         --t-slow, --ease-lock
//   BALAYER    une ligne de lecture passe une fois            --t-draw
//   ÉCLATER    un objet se sépare en couches                  --t-draw, --ease-in-out
// Pendant l'effort chronométré : aucun de ces verbes, seulement --t-instant.

import { useEffect, useRef, useState } from 'react';

export function useReducedMotion(): boolean {
  const [r, setR] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setR(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return r;
}

/**
 * Parallaxe au pointeur (ordinateur seulement) : publie --px et --py (-1 à 1)
 * sur l'élément. Coupée au toucher et en mouvement réduit.
 */
export function useParallax<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--px', x.toFixed(3));
        el.style.setProperty('--py', y.toFixed(3));
      });
    };
    const leave = () => {
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);
  return ref;
}

/** Compteur qui défile jusqu'à une valeur (lecture d'un résultat). */
export function useCountUp(target: number, ms = 700, decimals = 0): string {
  const [v, setV] = useState(target);
  const from = useRef(target);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) {
      setV(target);
      from.current = target;
      return;
    }
    const a = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, reduced]);
  return v.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
