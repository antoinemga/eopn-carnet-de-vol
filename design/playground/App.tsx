import { useEffect, useMemo, useState } from 'react';
import { applyTheme, type ThemeName } from '../../src/theme/tokens';
import { Icon, ICON_PATHS } from '../../src/shell/icons';
import { CommandPalette, type Commande } from '../stark/components';
import { getPrefs, onPrefs, setPrefs, signal } from '../stark/feedback';
import { Ouverture } from './screens/Ouverture';
import { Decouverte } from './screens/Decouverte';
import { Entrainement, type ExoId } from './screens/Entrainement';
import { Patrons } from './screens/Patrons';
import { Systeme } from './screens/Systeme';

export type Vue = 'ouverture' | 'decouverte' | 'entrainement' | 'patrons' | 'systeme';

const VUES: { id: Vue; num: string; label: string; titre: string; aide: string; icon: string }[] = [
  { id: 'ouverture', num: '00', label: 'Ouverture', titre: 'Système Stark', aide: '', icon: ICON_PATHS.accueil },
  {
    id: 'decouverte',
    num: '01',
    label: 'Découvrir',
    titre: 'Leçon : l’altimètre',
    aide: 'Une leçon type en cinq étapes : tu prédis, tu démontes, tu manipules, tu vérifies, tu retiens.',
    icon: ICON_PATHS.decouvrir,
  },
  {
    id: 'entrainement',
    num: '02',
    label: 'S’entraîner',
    titre: 'Exercices',
    aide: 'Trois formats du moteur, version Stark. Ta confiance est demandée avant la correction.',
    icon: ICON_PATHS.entrainer,
  },
  {
    id: 'patrons',
    num: '03',
    label: 'Patrons',
    titre: 'Catalogue des patrons',
    aide: 'Chaque format de leçon et d’exercice, son rendu Stark et la raison pédagogique.',
    icon: ICON_PATHS.carnet,
  },
  {
    id: 'systeme',
    num: '04',
    label: 'Système',
    titre: 'Système de design',
    aide: 'Matières, mouvement, son, composants. Tout ce que le fil Plateforme intègre.',
    icon: ICON_PATHS.cockpit,
  },
];

const lireVue = (): Vue => {
  const h = location.hash.replace('#', '');
  return (VUES.find((v) => v.id === h)?.id ?? 'ouverture') as Vue;
};

export function App() {
  const [vue, setVue] = useState<Vue>(lireVue);
  const [theme, setTheme] = useState<ThemeName>('nuit');
  const [cmd, setCmd] = useState(false);
  const [exo, setExo] = useState<ExoId>('carte');
  const [son, setSon] = useState(getPrefs().son);

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => onPrefs((p) => setSon(p.son)), []);
  useEffect(() => {
    const f = () => {
      setVue(lireVue());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const aller = (v: Vue) => {
    if (location.hash !== `#${v}`) location.hash = v;
    else setVue(v);
  };

  const commandes: Commande[] = useMemo(
    () => [
      { id: 'l-alti', groupe: 'Leçons', label: 'L’altimètre, éclaté', mots: 'instrument calage qnh qfe pieds', hint: '6 min', run: () => aller('decouverte') },
      { id: 'e-carte', groupe: 'Exercices', label: 'Pose la base sur la carte', mots: 'france base aerienne localisation', hint: 'carte', run: () => (setExo('carte'), aller('entrainement')) },
      { id: 'e-assoc', groupe: 'Exercices', label: 'Relie l’escadron à sa base', mots: 'escadron chasse association rafale mirage', hint: 'association', run: () => (setExo('assoc'), aller('entrainement')) },
      { id: 'e-estim', groupe: 'Exercices', label: 'Estime : ordres de grandeur', mots: 'rafale envergure masse distance nombre', hint: 'nombre', run: () => (setExo('estim'), aller('entrainement')) },
      { id: 'p-cat', groupe: 'Système', label: 'Catalogue des patrons', mots: 'patron format etape', run: () => aller('patrons') },
      { id: 's-sys', groupe: 'Système', label: 'Matières, mouvement et composants', mots: 'design jetons tokens couleurs', run: () => aller('systeme') },
      { id: 'r-theme', groupe: 'Réglages', label: theme === 'nuit' ? 'Passer en thème jour' : 'Passer en thème nuit', mots: 'theme nuit jour clair sombre', run: () => setTheme((t) => (t === 'nuit' ? 'jour' : 'nuit')) },
      { id: 'r-son', groupe: 'Réglages', label: son ? 'Couper le son' : 'Activer le son', mots: 'son audio volume', run: () => setPrefs({ son: !son }) },
      { id: 'r-hap', groupe: 'Réglages', label: getPrefs().haptique ? 'Couper les vibrations' : 'Activer les vibrations', mots: 'haptique vibration iphone', run: () => setPrefs({ haptique: !getPrefs().haptique }) },
    ],
    [theme, son],
  );

  const cur = VUES.find((v) => v.id === vue)!;

  return (
    <div className="shell blueprint stark">
      <div className="glow" aria-hidden="true" />
      <header className="head">
        <a className="brand" href="#ouverture">
          <span className="serif brand-name">EOPN</span>
          <span className="cap brand-sub">Système Stark</span>
        </a>
        <nav className="nav" aria-label="Planches">
          {VUES.map((v) => (
            <a key={v.id} href={`#${v.id}`} className="navi" aria-current={v.id === vue ? 'page' : undefined} onClick={() => signal('tick')}>
              <span className="mono navi-num">{v.num}</span>
              <Icon d={v.icon} />
              <span className="navi-label">{v.label}</span>
            </a>
          ))}
        </nav>
        <div className="head-tools">
          <button type="button" className="theme-toggle cmdk-open" onClick={() => setCmd(true)} aria-label="Ouvrir la commande (⌘K)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="M15.5 15.5 L21 21" />
            </svg>
            <span>Commande</span>
            <kbd className="mono">⌘K</kbd>
          </button>
          <button
            type="button"
            className="theme-toggle"
            aria-pressed={son}
            onClick={() => {
              setPrefs({ son: !son });
              if (!son) setTimeout(() => signal('lock'), 30);
            }}
            aria-label={son ? 'Couper le son' : 'Activer le son'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" />
              {son ? <path d="M16.5 8.5 A5 5 0 0 1 16.5 15.5 M19 6 A8.5 8.5 0 0 1 19 18" /> : <path d="M17 9 L22 14 M22 9 L17 14" />}
            </svg>
            <span>{son ? 'Son' : 'Muet'}</span>
          </button>
          <button type="button" className="theme-toggle" onClick={() => setTheme((t) => (t === 'nuit' ? 'jour' : 'nuit'))} aria-label={`Passer en thème ${theme === 'nuit' ? 'jour' : 'nuit'}`}>
            <Icon d={theme === 'nuit' ? ICON_PATHS.nuit : ICON_PATHS.jour} size={14} width={1.6} />
            <span>{theme === 'nuit' ? 'Nuit' : 'Jour'}</span>
          </button>
        </div>
      </header>

      {vue !== 'ouverture' && (
        <div className="band">
          <div className="band-title">
            <span className="serif band-num">{cur.num}</span>
            <span className="band-sep" aria-hidden="true" />
            <h1 className="serif band-h">{cur.titre}</h1>
          </div>
          <p className="band-hint">
            <Icon d={ICON_PATHS.info} size={18} />
            <span>{cur.aide}</span>
          </p>
        </div>
      )}

      <main className="main">
        {vue === 'ouverture' && <Ouverture aller={aller} ouvrirCmd={() => setCmd(true)} />}
        {vue === 'decouverte' && <Decouverte allerEntrainement={() => (setExo('estim'), aller('entrainement'))} />}
        {vue === 'entrainement' && <Entrainement exo={exo} setExo={setExo} />}
        {vue === 'patrons' && <Patrons />}
        {vue === 'systeme' && <Systeme ouvrirCmd={() => setCmd(true)} />}
      </main>

      <nav className="tabbar stark-tabbar" aria-label="Planches">
        {VUES.map((v) => (
          <a key={v.id} href={`#${v.id}`} aria-current={v.id === vue ? 'page' : undefined}>
            <Icon d={v.icon} size={20} />
            <span>{v.label}</span>
          </a>
        ))}
      </nav>

      <footer className="foot mono">
        <span>
          <span className="accent">■</span>&nbsp; PLANCHE {cur.num} / 04 · {cur.label.toUpperCase()}
        </span>
        <span className="foot-mid">EOPN · SYSTÈME STARK · MAQUETTE DE DESIGN, NON OFFICIELLE</span>
        <span className="foot-right">RÉV. S-1 · DA V4 + COUCHE HOLO</span>
      </footer>
      <svg className="corners" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0.8 2.4 V0.8 H2.4 M97.6 0.8 H99.2 V2.4 M0.8 97.6 V99.2 H2.4 M97.6 99.2 H99.2 V97.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <CommandPalette commandes={commandes} open={cmd} setOpen={setCmd} />
    </div>
  );
}
