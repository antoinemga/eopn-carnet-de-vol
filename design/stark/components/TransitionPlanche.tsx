import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from '../motion';

/**
 * Changement de planche (menu) : la nouvelle planche est montée tout de suite, donc la saisie n'est
 * jamais bloquée, et un trait de balayage la découvre en 420 ms. Le sens suit l'ordre des planches :
 * vers la droite quand on avance, vers la gauche quand on recule, pour garder la carte mentale.
 */
export function TransitionPlanche({ cle, rang, children, className = '' }: { cle: string; rang: number; children: ReactNode; className?: string }) {
  // Sens déduit pendant le rendu (motif « état dérivé des props ») : pas d'image intermédiaire.
  const [st, setSt] = useState<{ cle: string; rang: number; sens: 'avant' | 'arriere' | 'aucun' }>({ cle, rang, sens: 'aucun' });
  if (st.cle !== cle) setSt({ cle, rang, sens: rang >= st.rang ? 'avant' : 'arriere' });
  const sens = st.cle === cle ? st.sens : rang >= st.rang ? 'avant' : 'arriere';
  const reduit = useReducedMotion();
  return (
    <div key={cle} className={`tp${reduit ? '' : ` tp-${sens}`} ${className}`}>
      {children}
    </div>
  );
}

const GLYPHES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * Titre qui se « décode » de gauche à droite en 320 ms (lettres tirées au hasard puis figées).
 * Réservé aux titres de planche : jamais dans un énoncé ni pendant un exercice chronométré.
 */
export function DecodeTexte({ texte, duree = 320, className = '' }: { texte: string; duree?: number; className?: string }) {
  const [aff, setAff] = useState(texte);
  const reduit = useReducedMotion();
  useEffect(() => {
    if (reduit) {
      setAff(texte);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / duree);
      const n = Math.floor(k * texte.length);
      setAff(
        texte
          .split('')
          .map((c, i) => (i < n || c === ' ' ? c : GLYPHES[(Math.random() * GLYPHES.length) | 0]))
          .join(''),
      );
      if (k < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [texte, duree, reduit]);
  return (
    <span className={className} aria-label={texte}>
      <span aria-hidden="true">{aff}</span>
    </span>
  );
}
