// Vue extérieure d'un vrai Rafale B : vues en plan (arrière, profil, dessus) et vue 3/4 arrière en projection orthographique.
// Contours et traits tirés du plan 3 vues de Kaboldy (Wikimedia Commons, CC BY-SA 3.0), voir src/gen/rafale-b.ts.
// La vue 3/4 assemble deux plans réels (planforme et profil) en croix, chacun habillé de ses traits par une transformation affine.

import { useId } from 'react';
import type { FlightState } from '../gen/instruments';
import { DESSUS, FACE, FACE_Z0, PROFIL, X_REF, Y_AXE, Z_AILE, type Vue } from '../gen/rafale-b';
import './exterieur.css';

const IMG = { profil: './img/attitude/rafale-b-profil.webp', dessus: './img/attitude/rafale-b-dessus.webp' };

const d = (pts: number[][]) => 'M' + pts.map(([x, y]) => `${x} ${y}`).join('L') + 'Z';
const PATH_PROFIL = d(PROFIL.pts);
const PATH_DESSUS = d(DESSUS.pts);
// Vue arrière : miroir de la vue de face (le contour d'une projection est le même de face et de dos, à la symétrie près).
// Dans le dessin, la vue de face est tournée : x du dessin = vers le haut de l'avion, y vers le bas = vers la gauche de l'avion.
export const PATH_ARRIERE = d(FACE.pts.map(([x, y]) => [Math.round((Y_AXE - y) * 10) / 10, Math.round((FACE_Z0 - x) * 10) / 10]));

function Traits({ vue, src, id }: { vue: Vue; src: string; id: string }) {
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x={vue.ox - 20} y={vue.oy - 20} width={vue.w + 40} height={vue.h + 40}>
      <image href={src} x={vue.ox} y={vue.oy} width={vue.w} height={vue.h} preserveAspectRatio="none" />
    </mask>
  );
}

// ---------- Vues en plan ----------

export type Plan = 'arriere' | 'profil' | 'dessus';
export const NOM_PLAN: Record<Plan, string> = { arriere: 'VUE ARRIÈRE', profil: 'PROFIL GAUCHE', dessus: 'VUE DE DESSUS' };

/** Une vue en plan. `fantome` superpose, en pointillés, l'avion d'un autre état de vol (correction). */
export function VuePlan({ plan, st, fantome }: { plan: Plan; st: FlightState; fantome?: FlightState | null }) {
  const id = 'x' + useId().replace(/:/g, '');
  if (plan === 'arriere') {
    const ang = (s: FlightState) => `rotate(${s.bank} 0 -40)`;
    return (
      <svg viewBox="-560 -470 1120 720" className="ext-svg" role="img" aria-label={`Vue arrière, inclinaison ${Math.abs(st.bank)} degrés`}>
        <rect x={-560} y={-470} width={1120} height={430} className="ext-ciel" />
        <rect x={-560} y={-40} width={1120} height={290} className="ext-sol" />
        <line x1={-560} x2={560} y1={-40} y2={-40} className="ext-horizon" />
        {fantome && <path d={PATH_ARRIERE} transform={ang(fantome)} className="ext-fantome" />}
        <path d={PATH_ARRIERE} transform={ang(st)} className="ext-avion" />
        <line x1={0} x2={0} y1={-450} y2={-400} className="ext-repere" />
      </svg>
    );
  }
  if (plan === 'profil') {
    const ang = (s: FlightState) => `rotate(${s.pitch} ${X_REF} ${Z_AILE})`;
    return (
      <svg viewBox={`-10 ${Z_AILE - 470} 1420 760`} className="ext-svg" role="img" aria-label={`Profil, assiette ${st.pitch} degrés`}>
        <defs>
          <Traits vue={PROFIL} src={IMG.profil} id={id} />
        </defs>
        <rect x={-10} y={Z_AILE - 470} width={1420} height={470} className="ext-ciel" />
        <rect x={-10} y={Z_AILE} width={1420} height={290} className="ext-sol" />
        <line x1={-10} x2={1410} y1={Z_AILE} y2={Z_AILE} className="ext-horizon" />
        {fantome && <path d={PATH_PROFIL} transform={ang(fantome)} className="ext-fantome" />}
        <g transform={ang(st)}>
          <path d={PATH_PROFIL} className="ext-avion clair" />
          <rect x={PROFIL.ox} y={PROFIL.oy} width={PROFIL.w} height={PROFIL.h} mask={`url(#${id})`} className="ext-traits" />
        </g>
      </svg>
    );
  }
  const R = 700;
  const ang = (s: FlightState) => `rotate(${s.hdg - 270} ${X_REF} ${Y_AXE})`;
  return (
    <svg viewBox={`${X_REF - 780} ${Y_AXE - 780} 1560 1560`} className="ext-svg carre" role="img" aria-label={`Vue de dessus, cap ${st.hdg} degrés`}>
      <defs>
        <Traits vue={DESSUS} src={IMG.dessus} id={id} />
      </defs>
      <Rose cx={X_REF} cy={Y_AXE} r={R} />
      {fantome && <path d={PATH_DESSUS} transform={ang(fantome)} className="ext-fantome" />}
      <g transform={ang(st)}>
        <path d={PATH_DESSUS} className="ext-avion clair" />
        <rect x={DESSUS.ox} y={DESSUS.oy} width={DESSUS.w} height={DESSUS.h} mask={`url(#${id})`} className="ext-traits" />
      </g>
    </svg>
  );
}

const LETTRES: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'O' };

function Rose({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g className="ext-rose">
      <circle cx={cx} cy={cy} r={r} />
      {Array.from({ length: 36 }, (_, i) => {
        const a = ((i * 10 - 90) * Math.PI) / 180;
        const long = i % 3 === 0;
        const r0 = r - (long ? 46 : 24);
        return <line key={i} x1={cx + r * Math.cos(a)} y1={cy + r * Math.sin(a)} x2={cx + r0 * Math.cos(a)} y2={cy + r0 * Math.sin(a)} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const deg = i * 30;
        const a = ((deg - 90) * Math.PI) / 180;
        const rl = r + 44;
        return (
          <text key={deg} x={cx + rl * Math.cos(a)} y={cy + rl * Math.sin(a) + 20} className={LETTRES[deg] ? 'card' : ''}>
            {LETTRES[deg] ?? String(deg / 10)}
          </text>
        );
      })}
    </g>
  );
}

// ---------- Vue 3/4 arrière (projection orthographique) ----------

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (...vs: [number, V3][]): V3 => vs.reduce<V3>((s, [k, v]) => [s[0] + k * v[0], s[1] + k * v[1], s[2] + k * v[2]], [0, 0, 0]);
const rad = (g: number) => (g * Math.PI) / 180;

/** Axes de l'avion dans le repère terrestre (x est, y nord, z haut) : roulis, puis tangage, puis lacet. */
export function axes(st: Pick<FlightState, 'bank' | 'pitch' | 'hdg'>): { F: V3; R: V3; U: V3 } {
  const p = rad(st.bank), t = rad(st.pitch), h = rad(st.hdg);
  let F: V3 = [0, 1, 0], R: V3 = [1, 0, 0], U: V3 = [0, 0, 1];
  // roulis autour de F : inclinaison à droite = aile droite vers le bas
  [R, U] = [add([Math.cos(p), R], [-Math.sin(p), U]), add([Math.cos(p), U], [Math.sin(p), R])];
  // tangage autour de R : nez haut = F vers U
  [F, U] = [add([Math.cos(t), F], [Math.sin(t), U]), add([Math.cos(t), U], [-Math.sin(t), F])];
  // lacet autour de la verticale, sens horaire vu de dessus
  const yaw = (v: V3): V3 => [v[0] * Math.cos(h) + v[1] * Math.sin(h), -v[0] * Math.sin(h) + v[1] * Math.cos(h), v[2]];
  return { F: yaw(F), R: yaw(R), U: yaw(U) };
}

export function camera(azimut: number, site: number) {
  const a = rad(azimut), e = rad(site);
  const cf: V3 = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), -Math.sin(e)];
  const cr: V3 = [Math.cos(a), -Math.sin(a), 0];
  const cu: V3 = [cr[1] * cf[2] - cr[2] * cf[1], cr[2] * cf[0] - cr[0] * cf[2], cr[0] * cf[1] - cr[1] * cf[0]];
  return { cf, cr, cu };
}

type Cam = ReturnType<typeof camera>;
const ecran = (c: Cam, P: V3): [number, number] => [dot(P, c.cr), -dot(P, c.cu)];
const m = (v: number) => Math.round(v * 1000) / 1000;

interface Piece {
  key: string;
  depth: number;
  matrix: string;
  clip: [number, number, number, number]; // rectangle de demi-plan, en coordonnées du dessin
  path: string;
  img: 'profil' | 'dessus';
  vue: Vue;
  traits: boolean;
  ton: number; // 0 sombre .. 1 clair
}

function pieces(st: FlightState, c: Cam): Piece[] {
  const { F, R, U } = axes(st);
  const f2 = ecran(c, F), r2 = ecran(c, R), u2 = ecran(c, U);
  // planforme : (x, y) du dessin -> X = -(x - X_REF), Y = -(y - Y_AXE)
  const mPlan = `matrix(${m(-f2[0])} ${m(-f2[1])} ${m(-r2[0])} ${m(-r2[1])} ${m(X_REF * f2[0] + Y_AXE * r2[0])} ${m(X_REF * f2[1] + Y_AXE * r2[1])})`;
  // profil : (x, y) du dessin -> X = -(x - X_REF), Z = -(y - Z_AILE)
  const mProf = `matrix(${m(-f2[0])} ${m(-f2[1])} ${m(-u2[0])} ${m(-u2[1])} ${m(X_REF * f2[0] + Z_AILE * u2[0])} ${m(X_REF * f2[1] + Z_AILE * u2[1])})`;
  const vuDessus = dot(U, c.cf) < 0;
  const vuGauche = dot(R, c.cf) > 0;
  const tPlan = 0.35 + 0.65 * Math.abs(dot(U, c.cf));
  const tProf = 0.35 + 0.65 * Math.abs(dot(R, c.cf));
  const P = (X: number, Y: number, Z: number) => add([X, F], [Y, R], [Z, U]);
  const prof = (x: number, y: number) => dot(P(-(x - X_REF), 0, -(y - Z_AILE)), c.cf);
  const plan = (x: number, y: number) => dot(P(-(x - X_REF), -(y - Y_AXE), 0), c.cf);
  const D = DESSUS, Q = PROFIL;
  return [
    { key: 'aile-d', depth: plan(X_REF, Y_AXE - 260), matrix: mPlan, clip: [D.ox - 5, D.oy - 5, D.w + 10, Y_AXE - D.oy + 5] as [number, number, number, number], path: PATH_DESSUS, img: 'dessus' as const, vue: D, traits: vuDessus, ton: tPlan },
    { key: 'aile-g', depth: plan(X_REF, Y_AXE + 260), matrix: mPlan, clip: [D.ox - 5, Y_AXE, D.w + 10, D.oy + D.h - Y_AXE + 5] as [number, number, number, number], path: PATH_DESSUS, img: 'dessus' as const, vue: D, traits: vuDessus, ton: tPlan },
    { key: 'dos', depth: prof(X_REF + 150, Z_AILE - 120), matrix: mProf, clip: [Q.ox - 5, Q.oy - 5, Q.w + 10, Z_AILE - Q.oy + 5] as [number, number, number, number], path: PATH_PROFIL, img: 'profil' as const, vue: Q, traits: vuGauche, ton: tProf },
    { key: 'ventre', depth: prof(X_REF, Z_AILE + 30), matrix: mProf, clip: [Q.ox - 5, Z_AILE, Q.w + 10, Q.oy + Q.h - Z_AILE + 5] as [number, number, number, number], path: PATH_PROFIL, img: 'profil' as const, vue: Q, traits: vuGauche, ton: tProf },
  ].sort((a, b) => b.depth - a.depth);
}

/** Avion en 3/4, sol avec rose des caps et ombre portée. `azimut` = direction de visée de la caméra (degrés). */
export function Vue3D({ st, azimut, site = 20, fantome, sol = true, compact = false }: { st: FlightState; azimut: number; site?: number; fantome?: FlightState | null; sol?: boolean; compact?: boolean }) {
  const id = 'x' + useId().replace(/:/g, '');
  const c = camera(azimut, site);
  const H = compact ? 620 : 1050; // hauteur de l'avion au-dessus du sol, en unités du dessin
  const RR = compact ? 640 : 820;
  const solPt = (x: number, y: number) => ecran(c, [x, y, -H]);
  const rose = Array.from({ length: 73 }, (_, i) => solPt(RR * Math.sin(rad(i * 5)), RR * Math.cos(rad(i * 5))));
  const ombre = (s: FlightState) => {
    const { F, R } = axes(s);
    const proj = (X: number, Y: number) => {
      const w = add([X, F], [Y, R]);
      return solPt(w[0], w[1]);
    };
    return d(DESSUS.pts.map(([x, y]) => proj(-(x - X_REF), -(y - Y_AXE))));
  };
  const ps = pieces(st, c);
  const pf = fantome ? pieces(fantome, c) : [];
  // cadrage fixe : la scène tient dans ce cadre quelle que soit l'attitude
  const top = compact ? -720 : -1000;
  const larg = compact ? 1050 : 1150;
  const vb = `${-larg} ${top} ${2 * larg} ${Math.round(ecran(c, [0, 0, -H])[1] + RR * Math.sin(rad(site)) + 150 - top)}`;
  return (
    <svg viewBox={vb} className="ext-svg ext-3d" role="img" aria-label="Vue trois quarts arrière">
      <defs>
        <Traits vue={DESSUS} src={IMG.dessus} id={`${id}d`} />
        <Traits vue={PROFIL} src={IMG.profil} id={`${id}p`} />
        {ps.map((p) => (
          <clipPath key={p.key} id={`${id}${p.key}`} clipPathUnits="userSpaceOnUse">
            <rect x={p.clip[0]} y={p.clip[1]} width={p.clip[2]} height={p.clip[3]} />
          </clipPath>
        ))}
      </defs>
      {sol && (
        <g className="ext-rose3d">
          <path d={d(rose)} className="ext-sol3d" />
          {Array.from({ length: 36 }, (_, i) => {
            const a = rad(i * 10);
            const r0 = RR - (i % 3 === 0 ? 70 : 35);
            const [x1, y1] = solPt(RR * Math.sin(a), RR * Math.cos(a));
            const [x2, y2] = solPt(r0 * Math.sin(a), r0 * Math.cos(a));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const a = rad(i * 30);
            const [x, y] = solPt((RR + 85) * Math.sin(a), (RR + 85) * Math.cos(a));
            return (
              <text key={i} x={x} y={y + 22} className={LETTRES[i * 30] !== undefined ? 'card' : ''}>
                {LETTRES[i * 30] ?? String(i * 3)}
              </text>
            );
          })}
          {fantome && <path d={ombre(fantome)} className="ext-ombre fantome" />}
          <path d={ombre(st)} className="ext-ombre" />
        </g>
      )}
      {pf.map((p) => (
        <g key={'f' + p.key} transform={p.matrix}>
          <path d={p.path} clipPath={`url(#${id}${p.key})`} className="ext-fantome" />
        </g>
      ))}
      {ps.map((p) => (
        <g key={p.key} transform={p.matrix}>
          <g clipPath={`url(#${id}${p.key})`}>
            <path d={p.path} className="ext-avion3d" style={{ fill: `color-mix(in srgb, var(--ext-clair) ${Math.round(p.ton * 100)}%, var(--ext-sombre))` }} />
            {p.traits && <rect x={p.vue.ox} y={p.vue.oy} width={p.vue.w} height={p.vue.h} mask={`url(#${id}${p.img === 'dessus' ? 'd' : 'p'})`} className="ext-traits" />}
          </g>
        </g>
      ))}
    </svg>
  );
}
