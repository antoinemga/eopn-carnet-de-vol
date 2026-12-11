// Jetons de la direction artistique V4 « Plan d'ingénieur » (validée le 11/12/2026).
// Valeurs reprises telles quelles de la planche de référence.

export type ThemeName = 'nuit' | 'jour';

export interface Theme {
  name: ThemeName;
  label: string;
  bg: string;
  headBg: string;
  text: string;
  lead: string;
  muted: string;
  faint: string;
  rule: string;
  rule2: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  steel: string;
  ok: string;
  bad: string;
  okBg: string;
  badBg: string;
  panel: string;
  mat: string;
  stage: string;
  shade: string;
  gridMajor: string;
  gridMinor: string;
  glow: string;
  heroMask: string;
}

export const THEMES: Record<ThemeName, Theme> = {
  nuit: {
    name: 'nuit',
    label: 'Nuit',
    bg: '#0A1729',
    headBg: 'rgba(8,19,33,0.9)',
    text: '#ECE6D6',
    lead: '#C9CFD6',
    muted: '#9DABBB',
    faint: '#62758C',
    rule: 'rgba(141,182,218,0.15)',
    rule2: 'rgba(141,182,218,0.32)',
    accent: '#D8AC5E',
    accentSoft: 'rgba(216,172,94,0.14)',
    onAccent: '#14110B',
    steel: '#8DB6DA',
    ok: '#A6CC9C',
    bad: '#E5826B',
    okBg: 'rgba(166,204,156,0.09)',
    badBg: 'rgba(229,130,107,0.10)',
    panel: 'rgba(10,26,46,0.82)',
    mat: '#0E2036',
    stage: 'rgba(6,16,30,0.55)',
    shade: 'rgba(0,0,0,0.5)',
    gridMajor: 'rgba(141,182,218,0.085)',
    gridMinor: 'rgba(141,182,218,0.035)',
    glow:
      'radial-gradient(1000px 620px at 62% 46%, rgba(70,130,190,0.16), rgba(0,0,0,0) 70%), radial-gradient(1600px 900px at 50% 50%, rgba(0,0,0,0) 55%, rgba(2,8,16,0.55) 100%)',
    heroMask:
      'linear-gradient(90deg, rgba(10,23,41,0.96) 0%, rgba(10,23,41,0.7) 34%, rgba(10,23,41,0.05) 62%)',
  },
  jour: {
    name: 'jour',
    label: 'Jour',
    bg: '#EEE8D9',
    headBg: 'rgba(238,232,217,0.92)',
    text: '#16263A',
    lead: '#3A4656',
    muted: '#586474',
    faint: '#8B939D',
    rule: 'rgba(22,38,58,0.13)',
    rule2: 'rgba(22,38,58,0.3)',
    accent: '#9A691E',
    accentSoft: 'rgba(154,105,30,0.1)',
    onAccent: '#FBF7EE',
    steel: '#2E5C8E',
    ok: '#3C6D43',
    bad: '#A5332A',
    okBg: 'rgba(60,109,67,0.08)',
    badBg: 'rgba(165,51,42,0.07)',
    panel: 'rgba(250,247,239,0.88)',
    mat: '#F6F2E7',
    stage: 'rgba(255,253,247,0.45)',
    shade: 'rgba(22,38,58,0.16)',
    gridMajor: 'rgba(46,92,142,0.10)',
    gridMinor: 'rgba(46,92,142,0.04)',
    glow:
      'radial-gradient(1000px 620px at 62% 46%, rgba(255,255,255,0.5), rgba(255,255,255,0) 70%), radial-gradient(1600px 900px at 50% 50%, rgba(0,0,0,0) 60%, rgba(120,95,50,0.12) 100%)',
    heroMask:
      'linear-gradient(90deg, rgba(238,232,217,0.97) 0%, rgba(238,232,217,0.75) 34%, rgba(238,232,217,0.05) 62%)',
  },
};

/** Publie les jetons en variables CSS sur la racine du document. */
export function applyTheme(name: ThemeName): void {
  const t = THEMES[name];
  const root = document.documentElement;
  const map: Record<string, string> = {
    '--bg': t.bg,
    '--head-bg': t.headBg,
    '--text': t.text,
    '--lead': t.lead,
    '--muted': t.muted,
    '--faint': t.faint,
    '--rule': t.rule,
    '--rule2': t.rule2,
    '--accent': t.accent,
    '--accent-soft': t.accentSoft,
    '--on-accent': t.onAccent,
    '--steel': t.steel,
    '--ok': t.ok,
    '--bad': t.bad,
    '--ok-bg': t.okBg,
    '--bad-bg': t.badBg,
    '--panel': t.panel,
    '--mat': t.mat,
    '--stage': t.stage,
    '--shade': t.shade,
    '--grid-major': t.gridMajor,
    '--grid-minor': t.gridMinor,
    '--glow': t.glow,
    '--hero-mask': t.heroMask,
  };
  for (const [k, v] of Object.entries(map)) root.style.setProperty(k, v);
  root.dataset.theme = name;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
}
