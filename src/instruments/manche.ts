// Commandes de vol du collimateur : clavier, souris ou doigt (manche virtuel relatif), manette de jeu.
// Convention d'un vrai manche : poussé = piqué. Option « inverser » pour qui préfère l'inverse.
// Zone morte de 5 % et courbe exponentielle douce (gen/pilotage.ts, courbe) : précis près du neutre.

import { useEffect, useRef, type RefObject } from 'react';
import { clamp, courbe, type Cmd } from '../gen/pilotage';

export type Source = 'clavier' | 'pointeur' | 'manette' | 'manche';
export interface Manche {
  /** À appeler à chaque image : fait évoluer le clavier et lit la manette. Renvoie la commande mise en forme. */
  lire: (dt: number) => Cmd;
  /** Déflexion brute (−1 à 1), pour dessiner le manche. */
  brut: { x: number; y: number; thr: number; source: Source | null };
  /** Entrée d'un manche tactile externe (composant Stick). */
  externe: (x: number, y: number) => void;
  setThr: (t: number) => void;
}

const HAUT = ['ArrowUp', 'KeyW'];
const BAS = ['ArrowDown', 'KeyS'];
const GAUCHE = ['ArrowLeft', 'KeyA'];
const DROITE = ['ArrowRight', 'KeyD'];
const PLUS = ['KeyR', 'PageUp'];
const MOINS = ['KeyF', 'PageDown'];
const TOUTES = [...HAUT, ...BAS, ...GAUCHE, ...DROITE, ...PLUS, ...MOINS];

export const INVERSE_KEY = 'eopn:manche-inverse';
export const lireInverse = () => {
  try {
    return localStorage.getItem(INVERSE_KEY) === '1';
  } catch {
    return false;
  }
};

export function useManche(stage: RefObject<HTMLElement | null>, o: { actif: boolean; thr0: number; inverse: boolean }): Manche {
  const keys = useRef(new Set<string>());
  const k = useRef({ x: 0, y: 0 });
  const ptr = useRef<{ id: number; ox: number; oy: number; x: number; y: number } | null>(null);
  const ext = useRef({ x: 0, y: 0, t: 0 });
  const opts = useRef(o);
  opts.current = o;
  const m = useRef<Manche | null>(null);

  if (!m.current) {
    const brut: Manche['brut'] = { x: 0, y: 0, thr: o.thr0, source: null };
    m.current = {
      brut,
      externe: (x, y) => {
        ext.current = { x, y, t: performance.now() };
      },
      setThr: (t) => {
        brut.thr = clamp(t, 0, 1);
      },
      lire: (dt) => {
        const ks = keys.current;
        const has = (l: string[]) => l.some((c) => ks.has(c));
        // Clavier : la déflexion monte tant que la touche est tenue (un appui bref = petite correction)
        const tx = (has(DROITE) ? 1 : 0) - (has(GAUCHE) ? 1 : 0);
        const ty = (has(HAUT) ? 1 : 0) - (has(BAS) ? 1 : 0);
        const ramp = (v: number, t: number) => (t === 0 ? (Math.abs(v) < 6 * dt ? 0 : v - Math.sign(v) * 6 * dt) : clamp(v + t * 2.2 * dt * (Math.sign(v) === -t ? 3 : 1), -1, 1));
        k.current = { x: ramp(k.current.x, tx), y: ramp(k.current.y, ty) };
        if (has(PLUS)) brut.thr = clamp(brut.thr + 0.35 * dt, 0, 1);
        if (has(MOINS)) brut.thr = clamp(brut.thr - 0.35 * dt, 0, 1);

        let x = 0, y = 0;
        let source: Source | null = null;
        const p = ptr.current;
        if (p) {
          const el = stage.current;
          const R = el ? clamp(Math.min(el.clientWidth, el.clientHeight) * 0.16, 60, 120) : 90;
          let dx = (p.x - p.ox) / R, dy = (p.y - p.oy) / R;
          const d = Math.hypot(dx, dy);
          if (d > 1) (dx /= d), (dy /= d);
          x = dx;
          y = -dy; // glisser vers le haut = pousser le manche = piqué
          source = 'pointeur';
        } else if (performance.now() - ext.current.t < 250 && (ext.current.x || ext.current.y)) {
          x = ext.current.x;
          y = ext.current.y;
          source = 'manche';
        } else if (k.current.x || k.current.y) {
          x = k.current.x;
          y = k.current.y;
          source = 'clavier';
        }
        // Manette de jeu : stick gauche, gâchettes pour les gaz
        const gp = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected) : null;
        if (gp) {
          const gx = gp.axes[0] ?? 0, gy = gp.axes[1] ?? 0;
          if (!source && (Math.abs(gx) > 0.05 || Math.abs(gy) > 0.05)) {
            x = gx;
            y = -gy; // stick poussé (axe négatif) = piqué
            source = 'manette';
          }
          const plus = gp.buttons[7]?.value ?? 0, moins = gp.buttons[6]?.value ?? 0;
          if (plus > 0.05 || moins > 0.05) brut.thr = clamp(brut.thr + (plus - moins) * 0.4 * dt, 0, 1);
        }
        if (opts.current.inverse) y = -y;
        brut.x = x;
        brut.y = y;
        brut.source = source;
        return { x: courbe(x), y: courbe(y), thr: brut.thr };
      },
    };
  }

  useEffect(() => {
    if (!o.actif) {
      keys.current.clear();
      ptr.current = null;
      return;
    }
    const champ = (e: Event) => (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
    const down = (e: KeyboardEvent) => {
      if (!TOUTES.includes(e.code) || champ(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    const el = stage.current;
    const pd = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      el!.setPointerCapture(e.pointerId);
      ptr.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    };
    const pm = (e: PointerEvent) => {
      const p = ptr.current;
      if (p && p.id === e.pointerId) (p.x = e.clientX), (p.y = e.clientY);
    };
    const pu = (e: PointerEvent) => {
      if (ptr.current?.id === e.pointerId) ptr.current = null;
    };
    el?.addEventListener('pointerdown', pd);
    el?.addEventListener('pointermove', pm);
    el?.addEventListener('pointerup', pu);
    el?.addEventListener('pointercancel', pu);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      el?.removeEventListener('pointerdown', pd);
      el?.removeEventListener('pointermove', pm);
      el?.removeEventListener('pointerup', pu);
      el?.removeEventListener('pointercancel', pu);
      keys.current.clear();
      ptr.current = null;
    };
  }, [o.actif, stage]);

  return m.current;
}

/** Dessine le manche et la manette dans un coin du collimateur (aide à comprendre ce qu'on commande). */
export function dessinerManche(ctx: CanvasRenderingContext2D, b: Manche['brut'], x: number, y: number, r: number, couleur: string, faible: string, accent: string) {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = faible;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();
  const px = x + b.x * r, py = y - b.y * r; // poussé (piqué) = vers le haut
  ctx.strokeStyle = b.source ? accent : couleur;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.stroke();
  // manette
  const tx = x + r + 14, th = 2 * r;
  ctx.strokeStyle = faible;
  ctx.lineWidth = 1;
  ctx.strokeRect(tx, y - r, 6, th);
  ctx.fillStyle = couleur;
  ctx.fillRect(tx, y + r - th * b.thr, 6, th * b.thr);
  ctx.restore();
}
