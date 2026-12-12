// Repris du terrain d’essai du fil Design (design/playground/components/Hud.tsx), intégré tel quel dans l’appli.
import { useEffect, useRef } from 'react';

// Collimateur tête haute (HUD) de chasseur, symbologie générique : échelle de tangage par 5°,
// repère avion, vecteur vitesse, bandes de vitesse, d'altitude et de cap, échelle d'inclinaison.
// Mécanique de vol simplifiée mais cohérente :
//   taux de virage (°/s) = 1 091 × tan(inclinaison) / vitesse (kt)
//   vitesse verticale (ft/min) = 101,3 × vitesse (kt) × sin(pente)
//   facteur de charge en virage en palier = 1 / cos(inclinaison)
//   Mach = vitesse vraie / vitesse du son, atmosphère type OACI.

export interface Vol {
  pitch: number; // assiette, degrés
  bank: number; // inclinaison, degrés (positif = à droite)
  hdg: number; // cap, degrés
  spd: number; // vitesse, kt
  alt: number; // altitude, ft
  thr: number; // manette, 0 à 1
  gamma?: number; // pente, degrés (si absente : assiette − incidence)
  alpha?: number; // incidence affichée (écart repère avion / vecteur vitesse), degrés
  nord?: number; // position, ft (si absente, le HUD l'intègre lui-même)
  est?: number;
}

/** Repères de consigne (laiton) sur les bandes, l'échelle d'inclinaison et l'échelle de tangage. */
export interface Bugs {
  hdg?: number;
  alt?: number;
  spd?: number;
  bank?: number;
  gamma?: number; // vecteur fantôme : où poser le vecteur vitesse
}

/** Géométrie du dessin, passée au calque de l'exercice (portes, manche). */
export interface Geo {
  cx: number;
  cy: number;
  ppd: number; // pixels par degré
  W: number;
  H: number;
  v: Vol;
  HOLO: string;
  ACC: string;
  FAINT: string;
  mob: boolean;
}

export type Symbole = 'echelle' | 'horizon' | 'avion' | 'fpm' | 'vitesse' | 'altitude' | 'cap' | 'inclinaison' | 'donnees';

export const incidence = (spd: number) => 2.5 + 2 * (260 / Math.max(spd, 120)) ** 2;
export const tauxVirage = (bank: number, spd: number) => (1091 * Math.tan((bank * Math.PI) / 180)) / Math.max(spd, 60);
export const facteurCharge = (bank: number) => 1 / Math.cos((Math.min(Math.abs(bank), 80) * Math.PI) / 180);
export const vario = (v: Vol) => 101.27 * v.spd * Math.sin(((v.gamma ?? v.pitch - incidence(v.spd)) * Math.PI) / 180);
export function mach(spd: number, alt: number) {
  const T = Math.max(216.65, 288.15 - 0.0019812 * alt);
  return spd / (661.47 * Math.sqrt(T / 288.15));
}

/** Fait avancer la simulation de dt secondes vers les consignes (assiette, inclinaison). */
export function avancer(v: Vol, cible: { pitch: number; bank: number }, dt: number): Vol {
  const k = (tau: number) => 1 - Math.exp(-dt / tau);
  const bank = v.bank + (cible.bank - v.bank) * k(0.45);
  const pitch = v.pitch + (cible.pitch - v.pitch) * k(0.7);
  const gamma = pitch - incidence(v.spd);
  const dV = 7 * (v.thr - 0.55) - 19 * Math.sin((gamma * Math.PI) / 180) - 0.4 * (facteurCharge(bank) - 1) * 6;
  const spd = Math.max(130, Math.min(620, v.spd + dV * dt));
  const alt = Math.max(0, Math.min(50000, v.alt + (101.27 * spd * Math.sin((gamma * Math.PI) / 180) * dt) / 60));
  const hdg = (((v.hdg + tauxVirage(bank, spd) * dt) % 360) + 360) % 360;
  return { ...v, bank, pitch: alt <= 0 && pitch < 0 ? 0 : pitch, spd, alt, hdg };
}

interface Props {
  /** Lu à chaque image : la simulation vit hors de React pour ne pas re-rendre 60 fois par seconde. */
  get: () => Vol;
  /** Symbole mis en évidence (mode Découvrir). */
  sel?: Symbole | null;
  /** Éteint tout le collimateur, monde extérieur compris (lecture flash terminée). */
  masque?: boolean;
  /** Dessine le sol quadrillé en perspective derrière la symbologie. */
  monde?: boolean;
  /** Consignes affichées en laiton. */
  bugs?: Bugs | null;
  /** Calque dessiné par l'exercice entre le monde et la symbologie. */
  overlay?: ((ctx: CanvasRenderingContext2D, g: Geo) => void) | null;
  className?: string;
}

const pad3 = (n: number) => String(Math.round(n) % 360).padStart(3, '0');

/** Rendu canvas, redessiné à chaque image. Couleurs lues dans les variables CSS du thème. */
export function Hud({ get, sel = null, masque = false, monde = true, bugs = null, overlay = null, className = '' }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef({ get, sel, masque, monde, bugs, overlay });
  st.current = { get, sel, masque, monde, bugs, overlay };

  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    // Position au sol (pieds, nord/est) : sert à faire défiler la grille du terrain.
    const pos = { n: 0, e: 0, t: performance.now(), v: null as Vol | null };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      const css = getComputedStyle(c);
      const HOLO = css.getPropertyValue('--holo').trim() || '#B4D7F4';
      const ACC = css.getPropertyValue('--accent').trim() || '#D8AC5E';
      const FAINT = css.getPropertyValue('--holo-dim').trim() || 'rgba(180,215,244,.4)';
      const GND0 = css.getPropertyValue('--hud-gnd0').trim() || 'rgba(141,182,218,.10)';
      const GND1 = css.getPropertyValue('--hud-gnd1').trim() || 'rgba(141,182,218,.02)';
      const GRID = css.getPropertyValue('--hud-grid').trim() || 'rgba(141,182,218,.22)';
      const HAZE = css.getPropertyValue('--hud-haze').trim() || 'rgba(10,23,41,.9)';
      const { sel: s, masque: m, monde, bugs: bg, overlay: ov } = st.current;
      const v = st.current.get();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const now = performance.now();
      const dt = Math.min(0.05, (now - pos.t) / 1000);
      pos.t = now;
      if (v.nord !== undefined && v.est !== undefined) {
        pos.n = v.nord;
        pos.e = v.est;
        pos.v = v;
      } else if (v !== pos.v) {
        // l'état change : l'avion avance (figé en lecture flash : même objet, pas d'avance)
        const vfs = v.spd * 1.6878; // kt → ft/s
        pos.n += vfs * Math.cos((v.hdg * Math.PI) / 180) * dt;
        pos.e += vfs * Math.sin((v.hdg * Math.PI) / 180) * dt;
        pos.v = v;
      }
      const col = (k: Symbole) => (s === k ? ACC : s ? FAINT : HOLO);
      const lw = (k: Symbole) => (s === k ? 2.4 : 1.5);
      const mob = W < 560;
      const fs = mob ? 11 : 13;
      ctx.font = `500 ${fs}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'middle';
      const cx = W / 2;
      const cy = H * 0.48;
      const ppd = Math.min(H, W * 1.2) / 34; // pixels par degré de tangage

      if (m) return; // lecture flash : tout s'éteint, l'horizon trahirait la réponse

      // ---- Le monde extérieur : sol quadrillé en perspective, vu à travers le collimateur ----
      if (monde) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((-v.bank * Math.PI) / 180);
        ctx.translate(0, v.pitch * ppd);
        const f = ppd * (180 / Math.PI);
        const h = Math.max(150, v.alt);
        const L = Math.hypot(W, H) * 1.5;
        const sol = ctx.createLinearGradient(0, 0, 0, H);
        sol.addColorStop(0, GND0);
        sol.addColorStop(1, GND1);
        ctx.fillStyle = sol;
        ctx.fillRect(-L, 0, 2 * L, L);
        // Grille de 4 000 ft alignée nord/sud et est/ouest
        const S = 4000;
        const near = 400;
        const Dmax = 60 * S;
        const ps = Math.sin((v.hdg * Math.PI) / 180);
        const pc = Math.cos((v.hdg * Math.PI) / 180);
        const proj = (n: number, e: number) => {
          const dn = n - pos.n;
          const de = e - pos.e;
          return { D: dn * pc + de * ps, X: -dn * ps + de * pc };
        };
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const seg = (a: { D: number; X: number }, b: { D: number; X: number }) => {
          if (a.D < near && b.D < near) return;
          if (a.D < near) a = { D: near, X: a.X + ((b.X - a.X) * (near - a.D)) / (b.D - a.D) };
          if (b.D < near) b = { D: near, X: b.X + ((a.X - b.X) * (near - b.D)) / (a.D - b.D) };
          ctx.moveTo((f * a.X) / a.D, (f * h) / a.D);
          ctx.lineTo((f * b.X) / b.D, (f * h) / b.D);
        };
        const n0 = Math.floor((pos.n - Dmax) / S) * S;
        const e0 = Math.floor((pos.e - Dmax) / S) * S;
        for (let k = 0; k <= (2 * Dmax) / S; k++) {
          seg(proj(n0 + k * S, pos.e - Dmax), proj(n0 + k * S, pos.e + Dmax));
          seg(proj(pos.n - Dmax, e0 + k * S), proj(pos.n + Dmax, e0 + k * S));
        }
        ctx.stroke();
        // Brume : les lignes lointaines se fondent dans l'horizon
        const brume = ctx.createLinearGradient(0, 0, 0, Math.max(40, (f * h) / (S * 6)));
        brume.addColorStop(0, HAZE);
        brume.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = brume;
        ctx.fillRect(-L, 0, 2 * L, Math.max(40, (f * h) / (S * 6)));
        ctx.restore();
      }

      if (ov) ov(ctx, { cx, cy, ppd, W, H, v, HOLO, ACC, FAINT, mob });

      // ---- Échelle de tangage et horizon (tournent avec l'inclinaison) ----
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - W * 0.3, H * 0.13, W * 0.6, H * 0.66);
      ctx.clip();
      ctx.translate(cx, cy);
      ctx.rotate((-v.bank * Math.PI) / 180);
      ctx.translate(0, v.pitch * ppd);
      const half = Math.min(W * 0.17, 170);
      for (let p = -90; p <= 90; p += 5) {
        if (Math.abs(p - v.pitch) > 22) continue;
        const y = -p * ppd;
        if (p === 0) {
          ctx.strokeStyle = col('horizon');
          ctx.lineWidth = lw('horizon');
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(-W, y);
          ctx.lineTo(-half * 0.35, y);
          ctx.moveTo(half * 0.35, y);
          ctx.lineTo(W, y);
          ctx.stroke();
          continue;
        }
        ctx.strokeStyle = col('echelle');
        ctx.fillStyle = col('echelle');
        ctx.lineWidth = lw('echelle');
        ctx.setLineDash(p < 0 ? [8, 6] : []);
        const t = p > 0 ? 8 : -8;
        ctx.beginPath();
        ctx.moveTo(-half, y + t);
        ctx.lineTo(-half, y);
        ctx.lineTo(-half * 0.38, y);
        ctx.moveTo(half * 0.38, y);
        ctx.lineTo(half, y);
        ctx.lineTo(half, y + t);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'right';
        ctx.fillText(String(Math.abs(p)), -half - 8, y);
        ctx.textAlign = 'left';
        ctx.fillText(String(Math.abs(p)), half + 8, y);
      }
      ctx.restore();

      // ---- Repère avion (axe du fuselage), fixe ----
      ctx.strokeStyle = col('avion');
      ctx.lineWidth = lw('avion') + 0.4;
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy);
      ctx.lineTo(cx - 14, cy);
      ctx.lineTo(cx - 7, cy + 9);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 7, cy + 9);
      ctx.lineTo(cx + 14, cy);
      ctx.lineTo(cx + 28, cy);
      ctx.stroke();

      // ---- Vecteur vitesse : sous le repère avion de la valeur de l'incidence ----
      const alpha = v.alpha ?? (v.gamma !== undefined ? v.pitch - v.gamma : incidence(v.spd));
      const fy = cy + alpha * ppd;
      ctx.strokeStyle = col('fpm');
      ctx.lineWidth = lw('fpm') + 0.3;
      ctx.beginPath();
      ctx.arc(cx, fy, 8, 0, Math.PI * 2);
      ctx.moveTo(cx - 8, fy);
      ctx.lineTo(cx - 22, fy);
      ctx.moveTo(cx + 8, fy);
      ctx.lineTo(cx + 22, fy);
      ctx.moveTo(cx, fy - 8);
      ctx.lineTo(cx, fy - 16);
      ctx.stroke();

      // ---- Vecteur fantôme : où poser le vecteur vitesse pour tenir la pente voulue ----
      if (bg?.gamma !== undefined) {
        const g = v.gamma ?? v.pitch - alpha;
        const d = Math.max(-18, Math.min(18, bg.gamma - g)) * ppd;
        const b = (v.bank * Math.PI) / 180;
        const gx = cx - Math.sin(b) * d;
        const gy = fy - Math.cos(b) * d;
        ctx.save();
        ctx.strokeStyle = ACC;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(gx, gy, 8, 0, Math.PI * 2);
        ctx.moveTo(gx - 8, gy);
        ctx.lineTo(gx - 20, gy);
        ctx.moveTo(gx + 8, gy);
        ctx.lineTo(gx + 20, gy);
        ctx.stroke();
        ctx.restore();
      }

      // ---- Bande de cap (haut) ----
      const hy = H * 0.07;
      const hw = Math.min(W * 0.5, 460);
      const dpp = hw / 50; // pixels par degré de cap
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - hw / 2, hy - 20, hw, 44);
      ctx.clip();
      ctx.strokeStyle = col('cap');
      ctx.fillStyle = col('cap');
      ctx.lineWidth = lw('cap');
      ctx.textAlign = 'center';
      const h0 = Math.floor((v.hdg - 30) / 5) * 5;
      for (let h = h0; h <= v.hdg + 30; h += 5) {
        const x = cx + (h - v.hdg) * dpp;
        const big = ((h % 10) + 10) % 10 === 0;
        ctx.beginPath();
        ctx.moveTo(x, hy + 10);
        ctx.lineTo(x, hy + (big ? 0 : 5));
        ctx.stroke();
        if (big) ctx.fillText(pad3(((h % 360) + 360) % 360), x, hy - 9);
      }
      ctx.restore();
      ctx.strokeStyle = col('cap');
      ctx.fillStyle = col('cap');
      ctx.lineWidth = lw('cap');
      ctx.beginPath();
      ctx.moveTo(cx, hy + 13);
      ctx.lineTo(cx - 6, hy + 21);
      ctx.lineTo(cx + 6, hy + 21);
      ctx.closePath();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.strokeRect(cx - 26, hy + 26, 52, 22);
      ctx.fillText(pad3(v.hdg), cx, hy + 37);
      if (bg?.hdg !== undefined) {
        // consigne de cap : crochet laiton sur la bande, ou flèche au bord avec la valeur
        const d = ((((bg.hdg - v.hdg) % 360) + 540) % 360) - 180;
        const xb = cx + Math.max(-hw / 2, Math.min(hw / 2, d * dpp));
        ctx.strokeStyle = ACC;
        ctx.fillStyle = ACC;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xb - 7, hy - 22);
        ctx.lineTo(xb - 7, hy - 16);
        ctx.lineTo(xb + 7, hy - 16);
        ctx.lineTo(xb + 7, hy - 22);
        ctx.moveTo(xb, hy - 16);
        ctx.lineTo(xb, hy - 4);
        ctx.stroke();
        if (Math.abs(d * dpp) > hw / 2) {
          ctx.textAlign = d > 0 ? 'left' : 'right';
          ctx.fillText(`${d > 0 ? '' : '◀ '}${pad3(bg.hdg)}${d > 0 ? ' ▶' : ''}`, xb + (d > 0 ? 10 : -10), hy - 19);
        }
      }

      // ---- Bandes de vitesse (gauche) et d'altitude (droite) ----
      const tape = (x: number, val: number, step: number, label: number, k: Symbole, side: -1 | 1, txt: string, bug?: number) => {
        const th = H * 0.5;
        const ppu = th / (step * 12);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 70, cy - th / 2, 140, th);
        ctx.clip();
        ctx.strokeStyle = col(k);
        ctx.fillStyle = col(k);
        ctx.lineWidth = lw(k);
        ctx.textAlign = side < 0 ? 'left' : 'right'; // graduations et chiffres côté intérieur
        const v0 = Math.floor((val - step * 7) / step) * step;
        for (let u = v0; u <= val + step * 7; u += step) {
          if (u < 0) continue;
          const y = cy - (u - val) * ppu;
          const big = u % label === 0;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - side * (big ? 12 : 6), y);
          ctx.stroke();
          if (big) ctx.fillText(String(u), x - side * 16, y);
        }
        ctx.restore();
        ctx.strokeStyle = col(k);
        ctx.fillStyle = col(k);
        ctx.lineWidth = lw(k);
        ctx.beginPath();
        ctx.moveTo(x, cy - th / 2);
        ctx.lineTo(x, cy + th / 2);
        ctx.stroke();
        const bw = mob ? 50 : 70;
        const bx = side < 0 ? x - 14 - bw : x + 14;
        ctx.clearRect(bx, cy - 13, bw, 26);
        ctx.strokeRect(bx, cy - 13, bw, 26);
        ctx.textAlign = 'center';
        ctx.fillText(txt, bx + bw / 2, cy);
        if (bug !== undefined) {
          // consigne : crochet laiton côté extérieur, collé au bout de la bande si elle est hors champ
          const yb = Math.max(cy - th / 2, Math.min(cy + th / 2, cy - (bug - val) * ppu));
          const hors = Math.abs(bug - val) * ppu > th / 2;
          ctx.strokeStyle = ACC;
          ctx.fillStyle = ACC;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + side * 3, yb - 7);
          ctx.lineTo(x + side * 11, yb - 7);
          ctx.lineTo(x + side * 11, yb + 7);
          ctx.lineTo(x + side * 3, yb + 7);
          ctx.moveTo(x + side * 11, yb);
          ctx.lineTo(x + side * 3, yb);
          ctx.stroke();
          // valeur écrite seulement loin de la boîte (près du centre, la boîte et le crochet suffisent)
          if (Math.abs(yb - cy) > 22) {
            ctx.textAlign = side < 0 ? 'right' : 'left';
            ctx.fillText((hors ? (bug > val ? '▲ ' : '▼ ') : '') + Math.round(bug).toLocaleString('fr-FR'), x + side * 15, yb + (yb <= cy - th / 2 + 1 ? 12 : yb >= cy + th / 2 - 1 ? -12 : 0));
          }
        }
      };
      const tx = Math.min(W * (mob ? 0.28 : 0.33), 330);
      tape(cx - tx, v.spd, 10, 50, 'vitesse', -1, String(Math.round(v.spd)), bg?.spd);
      tape(cx + tx, v.alt, 100, 500, 'altitude', 1, Math.round(v.alt).toLocaleString('fr-FR'), bg?.alt);
      ctx.fillStyle = col('altitude');
      ctx.textAlign = 'center';
      const vs = vario(v);
      ctx.fillText(`${vs >= 0 ? '+' : '−'}${Math.abs(Math.round(vs / 10) * 10)}`, cx + tx + 14 + (mob ? 25 : 35), cy + 30);
      ctx.fillStyle = col('vitesse');
      ctx.fillText('KT', cx - tx - 14 - (mob ? 25 : 35), cy + 30);

      // ---- Échelle d'inclinaison (bas) ----
      const R = Math.min(H * 0.34, W * 0.3);
      const by = cy;
      ctx.strokeStyle = col('inclinaison');
      ctx.fillStyle = col('inclinaison');
      ctx.lineWidth = lw('inclinaison');
      for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
        const r = (a * Math.PI) / 180;
        const r1 = R;
        const r2 = R + (a % 30 === 0 ? 12 : 7);
        ctx.beginPath();
        ctx.moveTo(cx + r1 * Math.sin(r), by + r1 * Math.cos(r));
        ctx.lineTo(cx + r2 * Math.sin(r), by + r2 * Math.cos(r));
        ctx.stroke();
      }
      if (bg?.bank !== undefined) {
        const rb = (-bg.bank * Math.PI) / 180;
        ctx.save();
        ctx.translate(cx + (R + 15) * Math.sin(rb), by + (R + 15) * Math.cos(rb));
        ctx.rotate(-rb);
        ctx.strokeStyle = ACC;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(-6, 9);
        ctx.lineTo(6, 9);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = col('inclinaison');
        ctx.fillStyle = col('inclinaison');
        ctx.lineWidth = lw('inclinaison');
      }
      const br = (-v.bank * Math.PI) / 180;
      const px = cx + (R - 3) * Math.sin(br);
      const py = by + (R - 3) * Math.cos(br);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-br);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-6, -11);
      ctx.lineTo(6, -11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // ---- Données (bas gauche) : Mach, facteur de charge, incidence ----
      ctx.fillStyle = col('donnees');
      ctx.textAlign = 'left';
      const dx = cx - tx - (mob ? 30 : 60);
      const dy = cy + H * 0.3;
      ctx.fillText(`M ${mach(v.spd, v.alt).toFixed(2)}`, dx, dy);
      ctx.fillText(`G ${facteurCharge(v.bank).toFixed(1)}`, dx, dy + fs + 7);
      ctx.fillText(`α ${incidence(v.spd).toFixed(1)}`, dx, dy + 2 * (fs + 7));
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={cv} className={`hud-canvas ${className}`} aria-hidden="true" />;
}
