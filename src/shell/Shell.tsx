import { JarvisBouton, JarvisHote } from '../jarvis/Jarvis';
import { useMemo, useState, type ReactNode } from 'react';
import { CommandPalette, DecodeTexte, type Commande } from '../../design/stark/components';
import { getPrefs, setPrefs } from '../../design/stark/feedback';
import { REGISTRE } from '../content/registry';
import { SUITE_SKILLS } from '../gen/suites';
import { CODAGE_SKILLS } from '../gen/codage';
import { COMPARAISON_SKILL } from '../gen/comparaison';
import { ROTATION_SKILL } from '../gen/rotation';
import { MATRICES_SKILL } from '../gen/matrices';
import { PATRONS_SKILL } from '../gen/patrons';
import { useCarnet } from '../engine/carnet';
import { PreparationPlanche } from '../components/TableauPreparation';
import { stockageEnMemoire } from '../engine/db';
import { go, type Route } from '../lib/router';
import { Icon, ICON_PATHS } from './icons';
import { useSensPlanche } from './transition';
import './shell.css';

export interface Planche {
  route: Route;
  num: string;
  label: string;
  title: string;
  icon: string;
  /** Libellé court de la barre d'onglets du téléphone (8 onglets sur 390 px) */
  court?: string;
}

export const PLANCHES: Planche[] = [
  { route: 'accueil', num: '01', label: 'Accueil', title: 'Carnet de vol', icon: ICON_PATHS.accueil },
  { route: 'calcul', num: '02', label: 'Calcul', title: 'Calcul et problèmes', icon: ICON_PATHS.calcul },
  { route: 'cockpit', num: '03', label: 'Cockpit', title: 'Planche de bord', icon: ICON_PATHS.cockpit },
  { route: 'carte', num: '04', label: 'Carte', title: 'Carte et navigation', icon: ICON_PATHS.carte },
  { route: 'hangar', num: '05', label: 'Hangar', title: 'Le Hangar', icon: ICON_PATHS.hangar },
  { route: 'escadrons', num: '06', label: 'Escadrons', title: 'Escadres et escadrons', icon: ICON_PATHS.escadrons, court: 'Escadres' },
  { route: 'epreuves', num: '07', label: 'Épreuves', title: 'Épreuves de sélection', icon: ICON_PATHS.epreuves },
  { route: 'carnet', num: '08', label: 'Carnet', title: 'Progression et sauvegarde', icon: ICON_PATHS.carnet },
];

const ORDRE: Route[] = PLANCHES.map((p) => p.route);
const REV = 'RÉV. 2.1 · SPRINT 2';
const TOTAL = String(PLANCHES.length).padStart(2, '0');

export function ModeSwitch({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useCarnet();
  const quiz = mode === 'entrainer';
  return (
    <div role="group" aria-label="Mode" className={`mode-switch${compact ? ' compact' : ''}`} data-quiz={quiz}>
      <span className="thumb" aria-hidden="true" />
      <button type="button" aria-pressed={!quiz} onClick={() => setMode('decouvrir')}>
        <Icon d={ICON_PATHS.decouvrir} size={14} width={1.7} />
        <span>Découvrir</span>
      </button>
      <button type="button" aria-pressed={quiz} onClick={() => setMode('entrainer')}>
        <Icon d={ICON_PATHS.entrainer} size={14} width={1.7} />
        <span>S'entraîner</span>
      </button>
    </div>
  );
}

function ThemeToggle() {
  const { reglages, toggleTheme } = useCarnet();
  const nuit = reglages.theme === 'nuit';
  return (
    <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={`Passer en thème ${nuit ? 'jour' : 'nuit'}`}>
      <Icon d={nuit ? ICON_PATHS.nuit : ICON_PATHS.jour} size={14} width={1.6} />
      <span>{nuit ? 'Nuit' : 'Jour'}</span>
    </button>
  );
}

interface ShellProps {
  route: Route;
  children: ReactNode;
  /** Masque la navigation (pendant un vol chronométré) */
  focus?: boolean;
  hint?: string;
  showBand?: boolean;
}

export function Shell({ route, children, focus = false, hint, showBand = true }: ShellProps) {
  const { mode } = useCarnet();
  const current = PLANCHES.find((p) => p.route === route) ?? PLANCHES[0];
  const sens = useSensPlanche(route, ORDRE, focus);
  const marque = (
    <>
      <span className="serif brand-name">EOPN</span>
      <span className="cap brand-sub">Carnet de vol</span>
    </>
  );
  return (
    <div className={`shell blueprint${focus ? ' focus' : ''}`}>
      <div className="glow" aria-hidden="true" />
      <header className="head">
        {focus ? (
          // Exercice en cours : le logo ne navigue pas, on sort par le bouton de l'écran, qui clôt la séance.
          <span className="brand">{marque}</span>
        ) : (
          <a className="brand" href="#accueil" onClick={() => go('accueil')}>
            {marque}
          </a>
        )}
        {!focus && (
          <nav className="nav" aria-label="Navigation principale">
            {PLANCHES.map((p) => (
              <a key={p.route} href={`#${p.route}`} className="navi" aria-current={p.route === route ? 'page' : undefined}>
                <span className="mono navi-num">{p.num}</span>
                <Icon d={p.icon} />
                <span className="navi-label">{p.label}</span>
              </a>
            ))}
          </nav>
        )}
        <div className="head-tools">
          <JarvisBouton route={route} focus={focus} />
          <JarvisHote route={route} />
          {!focus && <Recherche />}
          {!focus && <ModeSwitch />}
          <ThemeToggle />
        </div>
      </header>

      {showBand && !focus && route !== 'accueil' && (
        <div className={`band${sens === 'aucun' ? '' : ' band-entre'}`}>
          <div className="band-title">
            <span className="serif band-num">{current.num}</span>
            <span className="band-sep" aria-hidden="true" />
            <h1 className="serif band-h">{sens === 'aucun' ? current.title : <DecodeTexte texte={current.title} duree={360} />}</h1>
          </div>
          {hint && (
            <p className="band-hint">
              <Icon d={ICON_PATHS.info} size={18} />
              <span>{hint}</span>
            </p>
          )}
          {(route === 'calcul' || route === 'cockpit' || route === 'carte' || route === 'hangar' || route === 'escadrons' || route === 'epreuves') && (
            <div className="band-mode">
              <ModeSwitch compact />
            </div>
          )}
          <svg className="ruler" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1440 10">
            <path d={RULER} stroke="currentColor" strokeWidth="1" pathLength={1} />
          </svg>
        </div>
      )}

      {stockageEnMemoire() && !focus && (
        <p className="memo-banner" role="status">
          Aperçu sans stockage durable : la progression disparaît à la fermeture. Exporte-la depuis le Carnet, ou utilise l’application installée.
        </p>
      )}
      <main className="main">
        <div className={`tp${sens === 'aucun' ? '' : ` tp-${sens}`}`}>
          {!focus && showBand && mode === 'entrainer' && route !== 'epreuves' && <PreparationPlanche route={route} />}
          {children}
        </div>
      </main>

      {!focus && (
        <nav className="tabbar" aria-label="Navigation">
          {PLANCHES.map((p) => (
            <a key={p.route} href={`#${p.route}`} aria-current={p.route === route ? 'page' : undefined}>
              <Icon d={p.icon} size={20} />
              <span>{p.court ?? p.label}</span>
            </a>
          ))}
        </nav>
      )}

      <footer className="foot mono">
        <span>
          <span className="accent">■</span>&nbsp; PLANCHE {current.num} / {TOTAL} · {current.label.toUpperCase()} · {mode === 'entrainer' ? "S'ENTRAÎNER" : 'DÉCOUVRIR'}
        </span>
        <span className="foot-mid">EOPN · CARNET DE VOL · DOCUMENT D'ENTRAÎNEMENT PERSONNEL, NON OFFICIEL</span>
        <span className="foot-right">
          {REV} · PLAN N° EOPN-{current.num}
        </span>
      </footer>
      <svg className="corners" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0.8 2.4 V0.8 H2.4 M97.6 0.8 H99.2 V2.4 M0.8 97.6 V99.2 H2.4 M97.6 99.2 H99.2 V97.6" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

const RULER = (() => {
  let d = '';
  for (let x = 30; x <= 1410; x += 20) d += `M${x} 9 V${(x - 30) % 100 === 0 ? 2 : 6} `;
  return d;
})();

/** En-tête de section dans une page (titre italique + légende en capitales). */
export function SectionHead({ title, caption, right }: { title: string; caption?: string; right?: ReactNode }) {
  return (
    <div className="section-head">
      <div className="section-left">
        <span className="serif section-title">{title}</span>
        {caption && <span className="cap muted">{caption}</span>}
      </div>
      {right && <div className="mono section-right">{right}</div>}
    </div>
  );
}

// ---------- Commande (⌘K / Ctrl K) ----------

function Recherche() {
  const { setMode, toggleTheme, reglages } = useCarnet();
  const [open, setOpen] = useState(false);
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const commandes = useMemo<Commande[]>(() => {
    const c: Commande[] = PLANCHES.map((p) => ({ id: `p:${p.route}`, label: `${p.num} · ${p.title}`, groupe: 'Planches', mots: p.label, run: () => go(p.route) }));
    for (const l of REGISTRE.lecons.values())
      c.push({
        id: `l:${l.id}`,
        label: l.titre,
        groupe: 'Leçons',
        hint: `${l.dureeMin} MIN`,
        mots: `${l.domaine} ${l.eopn.join(' ')} decouvrir`,
        run: () => {
          setMode('decouvrir');
          go(l.domaine === 'hangar' ? 'hangar' : 'epreuves', { lecon: l.id });
        },
      });
    const nb = new Map<string, number>();
    for (const it of REGISTRE.items.values()) nb.set(it.competence, (nb.get(it.competence) ?? 0) + 1);
    for (const comp of REGISTRE.competences.values())
      if (nb.get(comp.id))
        c.push({
          id: `c:${comp.id}`,
          label: comp.nom,
          groupe: 'S’entraîner',
          hint: `${nb.get(comp.id)} Q`,
          mots: `${comp.domaine} ${comp.eopn.join(' ')} entrainer exercice`,
          run: () => {
            setMode('entrainer');
            go('epreuves', { train: comp.id });
          },
        });
    for (const [id, s] of Object.entries(SUITE_SKILLS))
      if (!nb.get(id))
        c.push({ id: `g:${id}`, label: s.name, groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'suites logique', run: () => (setMode('entrainer'), go('epreuves', { train: id })) });
    for (const [id, k] of Object.entries(CODAGE_SKILLS))
      c.push({ id: `g:${id}`, label: `Sprint · ${k.name}`, groupe: 'S’entraîner', hint: '90 S', mots: 'codage psychotechnique vitesse', run: () => (setMode('entrainer'), go('epreuves', { train: id })) });
    c.push({ id: 'g:barrage', label: 'Planche de barrage', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'barrage attention psychotechnique', run: () => (setMode('entrainer'), go('epreuves', { train: 'barrage' })) });
    c.push({ id: 'g:matrices', label: 'Matrices', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'matrices grille raisonnement logique figures superposition', run: () => (setMode('entrainer'), go('epreuves', { train: MATRICES_SKILL })) });
    c.push({ id: 'g:patrons', label: 'Patrons de cube', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'patrons cube pliage dé faces opposées spatial raisonnement', run: () => (setMode('entrainer'), go('epreuves', { train: PATRONS_SKILL })) });
    c.push({ id: 'g:pilotage', label: 'Pilotage tête haute', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'pilotage collimateur hud tête haute vecteur vitesse portes couloir virage palier secpil manche', run: () => (setMode('entrainer'), go('cockpit', { train: 'pilotage-hud' })) });
    c.push({ id: 'g:attitude', label: 'Attitude inverse', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'attitude inverse horizon artificiel inclinaison assiette cap rafale vue extérieure instruments', run: () => (setMode('entrainer'), go('cockpit', { train: 'attitude-inverse' })) });
    c.push({ id: 'g:salleops', label: 'Salle d’opérations', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'salle operations radar contacts priorites structuration classement drones navires', run: () => (setMode('entrainer'), go('epreuves', { train: 'salle-operations' })) });
    c.push({ id: 'g:palonnier', label: 'Palonnier', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'palonnier pieds bille reflexe psychotechnique coordination', run: () => (setMode('entrainer'), go('epreuves', { train: 'palonnier' })) });
    c.push({ id: 'g:multitache', label: 'Poste multitâche', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'multitache multitâche poursuite jauges calcul priorite attention t3a psychotechnique', run: () => (setMode('entrainer'), go('epreuves', { train: 'multitache' })) });
    c.push({ id: 'g:poursuite', label: 'Poursuite en double tâche', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'poursuite secpil manche palonnier double tache coordination', run: () => (setMode('entrainer'), go('epreuves', { train: 'poursuite' })) });
    c.push({ id: 'g:rotation', label: 'Rotation mentale', groupe: 'S’entraîner', hint: 'GÉNÉRATEUR', mots: 'rotation mentale spatial cubes miroir raisonnement', run: () => (setMode('entrainer'), go('epreuves', { train: ROTATION_SKILL })) });
    c.push({ id: 'g:comparaison', label: 'Sprint · Comparaison de chaînes', groupe: 'S’entraîner', hint: '60 S', mots: 'comparaison chaines identiques differentes attention psychotechnique', run: () => (setMode('entrainer'), go('epreuves', { train: COMPARAISON_SKILL })) });
    for (const a of REGISTRE.appareils.values())
      c.push({
        id: `a:${a.id}`,
        label: a.nom,
        groupe: 'Hangar',
        hint: a.nomCourt.toUpperCase(),
        mots: `${a.nomCourt} avion appareil`,
        run: () => {
          setMode('decouvrir');
          go('hangar', { appareil: a.id });
        },
      });
    c.push(
      { id: 'r:theme', label: `Passer en thème ${reglages.theme === 'nuit' ? 'jour' : 'nuit'}`, groupe: 'Réglages', mots: 'theme couleur sombre clair', run: toggleTheme },
      {
        id: 'r:son',
        label: getPrefs().son ? 'Couper les sons et vibrations' : 'Activer le son à la correction',
        groupe: 'Réglages',
        mots: 'son audio vibration haptique',
        run: () => setPrefs(getPrefs().son ? { son: false, haptique: false } : { son: true }),
      },
      { id: 'r:export', label: 'Sauvegarder ma progression', groupe: 'Réglages', mots: 'export sauvegarde json carnet', run: () => go('carnet') },
    );
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reglages.theme, open]);
  return (
    <>
      <button type="button" className="theme-toggle recherche" onClick={() => setOpen(true)} aria-label="Aller à… (Ctrl K)">
        <Icon d={ICON_PATHS.chercher} size={14} width={1.6} />
        <span className="mono">{mac ? '⌘K' : 'CTRL K'}</span>
      </button>
      <CommandPalette commandes={commandes} open={open} setOpen={setOpen} />
    </>
  );
}
