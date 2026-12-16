// Micro-interactions sans dépendance. Toutes s'éteignent au tactile grossier et en mouvement réduit.

/** Inclinaison au survol (3° au plus) et reflet qui suit le pointeur : poser sur une carte cliquable. */
export function tiltHandlers(max = 3) {
  const actif = () =>
    typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      if (!actif()) return;
      const r = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      const s = e.currentTarget.style;
      s.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
      s.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
      s.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      s.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    },
    onPointerLeave(e: React.PointerEvent<HTMLElement>) {
      const s = e.currentTarget.style;
      s.setProperty('--rx', '0deg');
      s.setProperty('--ry', '0deg');
    },
  };
}
