// Géométrie des six instruments de base (disposition en T), dessinés dans une boîte de 220 × 220.
// Repris de la planche V4 validée, avec les conventions des cadrans réels.

export const CX = 110;
export const CY = 110;

const f1 = (n: number) => Math.round(n * 10) / 10;

export function pt(a: number, r: number): [number, number] {
  const t = (a * Math.PI) / 180;
  return [CX + r * Math.sin(t), CY - r * Math.cos(t)];
}

export function ticks(angles: number[], r1: number, r2: number): string {
  return angles
    .map((a) => {
      const p = pt(a, r1);
      const q = pt(a, r2);
      return `M${f1(p[0])} ${f1(p[1])} L${f1(q[0])} ${f1(q[1])}`;
    })
    .join(' ');
}

export function arc(a1: number, a2: number, r: number): string {
  const p = pt(a1, r);
  const q = pt(a2, r);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M${f1(p[0])} ${f1(p[1])} A${r} ${r} 0 ${large} 1 ${f1(q[0])} ${f1(q[1])}`;
}

export interface Label {
  x: number;
  y: number;
  t: string;
  s: number;
  tr?: string;
}

export function lab(a: number, r: number, t: string, s: number, upright: boolean): Label {
  const p = pt(a, r);
  return { x: f1(p[0]), y: f1(p[1] + s * 0.35), t, s, tr: upright ? undefined : `rotate(${a} ${f1(p[0])} ${f1(p[1])})` };
}

export function range(a: number, b: number, s: number): number[] {
  const o: number[] = [];
  for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v * 1000) / 1000);
  return o;
}

// Anémomètre : 40 à 220 kt sur 300°
export const asA = (v: number) => -150 + ((Math.max(30, Math.min(230, v)) - 40) / 180) * 300;
export const ASI = {
  ticks: ticks(range(40, 220, 5).map(asA), 92, 84),
  major: ticks(range(40, 220, 20).map(asA), 92, 78),
  labels: range(40, 220, 20).map((v) => lab(asA(v), 64, String(v), 15, true)),
  arcs: [
    { d: arc(asA(50), asA(100), 88), c: '#FFFFFF', w: 5 }, // plage volets
    { d: arc(asA(60), asA(160), 94), c: '#22B24C', w: 5 }, // utilisation normale
    { d: arc(asA(160), asA(200), 94), c: '#F2C21B', w: 5 }, // prudence
    { d: ticks([asA(200)], 98, 78), c: '#E3261F', w: 4 }, // VNE
  ],
};

// Altimètre : 0 à 9, une graduation tous les 20 ft
export const ALT = {
  ticks: ticks(range(0, 358, 7.2), 92, 85),
  major: ticks(range(0, 359, 36), 92, 78),
  labels: range(0, 9, 1).map((d) => lab(d * 36, 64, String(d), 20, true)),
};

// Variomètre : ±2 000 ft/min, zéro à 9 h
export const vsA = (v: number) => -90 + (Math.max(-2000, Math.min(2000, v)) / 2000) * 170;
export const VSI = {
  ticks: ticks(range(-2000, 2000, 100).map(vsA), 92, 85),
  major: ticks(range(-2000, 2000, 500).map(vsA), 92, 78),
  labels: [0, 500, 1000, 1500, 2000, -500, -1000, -1500, -2000].map((v) => lab(vsA(v), 64, String(Math.abs(v) / 100), 16, true)),
};

// Conservateur de cap : rose graduée tous les 5°
export const HDG = {
  ticks: ticks(range(0, 355, 5), 92, 86),
  major: ticks(range(0, 350, 10), 92, 80),
  labels: range(0, 330, 30).map((h) => {
    const t = ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' } as Record<number, string>)[h] ?? String(h / 10);
    return lab(h, 66, t, t.length === 1 && Number.isNaN(Number(t)) ? 20 : 15, false);
  }),
};

export const AI_SCALE = `${ticks([-60, -30, -20, -10, 10, 20, 30, 60], 96, 88)} ${ticks([-30, 30, -60, 60], 98, 84)}`;
export const AI_TRI = [-45, 45]
  .map((a) => {
    const p = pt(a, 97);
    const l = pt(a - 3, 89);
    const r = pt(a + 3, 89);
    return `M${f1(p[0])} ${f1(p[1])} L${f1(l[0])} ${f1(l[1])} L${f1(r[0])} ${f1(r[1])} Z`;
  })
  .join(' ');

export const TC = {
  ticks: ticks([-20, 20, 0], 92, 82),
  major: ticks([-20, 20], 94, 78),
  labels: [lab(-48, 74, 'L', 16, true), lab(48, 74, 'R', 16, true)],
};

export const NEEDLE = 'M107 112 L108 36 L110 26 L112 36 L113 112 Z';
export const NEEDLE_SHORT = 'M105 112 L106 62 L110 50 L114 62 L115 112 Z';
export const NEEDLE_THIN = 'M109.2 112 L109.4 30 L110 24 L110.6 30 L110.8 112 Z M106 34 L110 22 L114 34 Z';

export const INFO: Record<string, { name: string; text: string; tip: string }> = {
  asi: {
    name: 'Anémomètre',
    text: "Vitesse indiquée par rapport à l'air, en nœuds. Arc blanc : plage d'utilisation des volets. Arc vert : utilisation normale. Arc jaune : prudence, en air calme seulement. Trait rouge : vitesse à ne jamais dépasser.",
    tip: "Codes couleur des avions légers. Sur un avion de chasse, l'information est aussi sur l'écran tête haute.",
  },
  ai: {
    name: 'Horizon artificiel',
    text: "Assiette (nez au-dessus ou au-dessous de l'horizon) et inclinaison. La maquette orange est fixe : c'est l'horizon qui bouge. Graduations d'inclinaison : 10, 20, 30, 45 et 60°.",
    tip: "Piège classique : en virage à droite, la ligne d'horizon penche vers la gauche.",
  },
  alt: {
    name: 'Altimètre',
    text: 'Trois aiguilles : la grande indique les centaines de pieds, la petite les milliers, la fine à triangle les dizaines de milliers. La fenêtre de droite affiche le calage, ici 1013 hPa.',
    tip: "Lis d'abord la petite aiguille (milliers), puis la grande (centaines).",
  },
  tc: {
    name: 'Indicateur de virage et bille',
    text: "La maquette donne le taux de virage. Sur le repère L ou R, l'avion vire à 3° par seconde : un tour complet en 2 minutes. La bille indique la symétrie du vol.",
    tip: '« Le pied chasse la bille » : on met du palonnier du côté où la bille est partie.',
  },
  hdg: {
    name: 'Conservateur de cap',
    text: "Cap magnétique sur une rose qui tourne sous l'index orange. Les chiffres sont en dizaines de degrés : 3 = 030°, 21 = 210°.",
    tip: 'Il dérive avec le temps : on le recale régulièrement sur le compas magnétique.',
  },
  vsi: {
    name: 'Variomètre',
    text: "Vitesse verticale en centaines de pieds par minute. Aiguille au-dessus du 0 : on monte. Au-dessous : on descend.",
    tip: "Il réagit avec un léger retard : en palier, on contrôle d'abord l'assiette sur l'horizon.",
  },
};
