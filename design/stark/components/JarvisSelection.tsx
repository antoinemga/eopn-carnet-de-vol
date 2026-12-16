// Sélectionner un passage (souris) fait apparaître « Demander à JARVIS » juste au-dessus.
// Au tactile, rien : la sélection native et son menu restent intacts.

import { useEffect, useState } from 'react';

interface Props {
  /** Sélecteur de la zone où la sélection compte (jamais un exercice noté). */
  zone: string;
  onDemander: (extrait: string) => void;
}

export function JarvisSelection({ zone, onDemander }: Props) {
  const [pos, setPos] = useState<{ x: number; y: number; t: string } | null>(null);
  useEffect(() => {
    if (typeof matchMedia !== 'undefined' && !matchMedia('(pointer: fine)').matches) return;
    const lire = () => {
      const s = document.getSelection();
      const t = s?.toString().trim() ?? '';
      if (!s || s.rangeCount === 0 || t.length < 3 || t.length > 240) return setPos(null);
      const el = s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement;
      if (!el?.closest(zone) || el.closest('.chrono, .jd, input, textarea')) return setPos(null);
      const r = s.getRangeAt(0).getBoundingClientRect();
      setPos({ x: r.left + r.width / 2, y: r.top, t });
    };
    const up = () => setTimeout(lire, 0);
    const out = () => setPos(null);
    document.addEventListener('mouseup', up);
    document.addEventListener('scroll', out, true);
    return () => (document.removeEventListener('mouseup', up), document.removeEventListener('scroll', out, true));
  }, [zone]);
  if (!pos) return null;
  return (
    <button
      type="button"
      className="jsel press"
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => (onDemander(pos.t), setPos(null), document.getSelection()?.removeAllRanges())}
    >
      <span className="jsel-o" aria-hidden="true" />
      Demander à JARVIS
    </button>
  );
}
