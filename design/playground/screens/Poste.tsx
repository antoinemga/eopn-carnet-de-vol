import { useEffect, useRef, useState } from 'react';
import { FRANCE_PATH } from '../../../src/geo/carte-data';
import { JarvisCore, Readout, telemetrie, tiltHandlers } from '../../stark/components';
import { signal } from '../../stark/feedback';

// Planche « Poste de commandement » : l'accueil et le pupitre S'entraîner montés en gamme.
// Toutes les valeurs sont des DONNÉES D'EXEMPLE : dans l'appli, elles viennent de la base locale
// (streak, dueRevisions, weakestSkill, successRate, échelons ; voir design/specs/S-4-poste.md).

const EXEMPLE = {
  serie: 4,
  dues: 7,
  reussite7j: 0.78,
  minutesSemaine: 52,
  faible: { nom: 'Temps de vol', taux: 0.58, epreuve: 'EOPN-012' },
  derniere: 'hier, 14 min',
};

/** La phrase de briefing est construite par des règles fixes, pas par une IA : elle est donc toujours juste. */
function phraseBriefing(e: typeof EXEMPLE): string[] {
  const out: string[] = [];
  out.push(e.serie > 1 ? `Série de ${e.serie} jours. Dernière séance : ${e.derniere}.` : 'Première séance de la série : on pose les bases.');
  if (e.dues > 0) out.push(`${e.dues} révisions t’attendent aujourd’hui : on commence par elles, environ ${Math.max(2, Math.round(e.dues * 0.8))} minutes.`);
  out.push(`Point faible : ${e.faible.nom.toLowerCase()}, ${Math.round(e.faible.taux * 100)} % de réussite. La mission de 15 minutes lui donne deux étapes.`);
  return out;
}

export function Poste({ ouvrirJarvis }: { ouvrirJarvis: (question: string) => void }) {
  return (
    <div className="pc">
      <Briefing ouvrirJarvis={ouvrirJarvis} />
      <Pupitre />
    </div>
  );
}

/* ---------- Briefing JARVIS ---------- */
function Briefing({ ouvrirJarvis }: { ouvrirJarvis: (q: string) => void }) {
  const lignes = phraseBriefing(EXEMPLE);
  const [etat, setEtat] = useState<'analyse' | 'reponse'>('analyse');
  useEffect(() => {
    const t = setTimeout(() => setEtat('reponse'), 650);
    return () => clearTimeout(t);
  }, []);
  return (
    <section className="pc-brief" aria-label="Briefing du jour">
      <div className="pc-brief-tete">
        <JarvisCore etat={etat} size={52} />
        <div>
          <span className="cap accent">Briefing JARVIS · mardi 15 décembre</span>
          <h2 className="serif pc-h">Plan de vol du jour</h2>
        </div>
        <span className="mono faint pc-ex">DONNÉES D’EXEMPLE</span>
      </div>
      <div className="pc-relevés">
        <Releve label="Série en cours" valeur={EXEMPLE.serie} suffixe=" j" />
        <Releve label="Révisions dues" valeur={EXEMPLE.dues} alerte />
        <Releve label="Réussite sur 7 jours" valeur={EXEMPLE.reussite7j * 100} suffixe=" %" />
        <Releve label="Entraînement cette semaine" valeur={EXEMPLE.minutesSemaine} suffixe=" min" />
      </div>
      {etat === 'reponse' && (
        <div className="pc-phrase" aria-live="polite">
          {lignes.map((l, i) => (
            <p key={i} style={{ animationDelay: `${i * 160}ms` }}>
              {l}
            </p>
          ))}
        </div>
      )}
      <div className="pc-actions">
        <button type="button" className="btn press" onClick={() => (signal('lock'), telemetrie('Mission lancée · 15 min · 5 étapes', 'ok'))}>
          Décoller · 15 min
        </button>
        <button
          type="button"
          className="btn ghost press"
          onClick={() => ouvrirJarvis(`Pourquoi le temps de vol est-il mon point faible, et comment progresser vite ?`)}
        >
          Demander pourquoi
        </button>
        <span className="mono faint pc-regle">Règles fixes, aucune IA : révisions d’abord, puis le point faible.</span>
      </div>
    </section>
  );
}

function Releve({ label, valeur, suffixe = '', alerte = false }: { label: string; valeur: number; suffixe?: string; alerte?: boolean }) {
  return (
    <div className={`pc-rel${alerte ? ' alerte' : ''}`}>
      <Readout valeur={valeur} format={(v) => `${Math.round(v).toLocaleString('fr-FR')}${suffixe}`} className="pc-rel-v" />
      <span className="cap faint">{label}</span>
    </div>
  );
}

/* ---------- Pupitre S'entraîner ---------- */
type Apercu = 'cadran' | 'carte' | 'calcul' | 'hud';
interface Poste {
  id: string;
  apercu: Apercu;
  epreuve: string;
  titre: string;
  but: string;
  echelon: number | null;
  reussite: number | null;
  historique: number[];
  lancer: string;
}
const POSTES: Poste[] = [
  {
    id: 'lecture',
    apercu: 'cadran',
    epreuve: 'EOPN-010 · EOPN-011',
    titre: 'Lecture rapide',
    but: 'Six cadrans réels, une valeur à lire vite.',
    echelon: 3,
    reussite: 0.82,
    historique: [0.6, 0.66, 0.7, 0.68, 0.75, 0.8, 0.82],
    lancer: '10 lectures',
  },
  {
    id: 'nav',
    apercu: 'carte',
    epreuve: 'EOPN-012 · EOPN-019',
    titre: 'Navigation',
    but: 'Placer, reconnaître, estimer route, distance, temps.',
    echelon: 2,
    reussite: 0.58,
    historique: [0.5, 0.55, 0.52, 0.6, 0.57, 0.55, 0.58],
    lancer: '10 questions',
  },
  {
    id: 'calcul',
    apercu: 'calcul',
    epreuve: 'EOPN-001',
    titre: 'Sprint de calcul',
    but: 'Calcul mental enchaîné contre la montre.',
    echelon: 4,
    reussite: 0.88,
    historique: [0.8, 0.82, 0.85, 0.84, 0.86, 0.9, 0.88],
    lancer: '90 s',
  },
  {
    id: 'pilotage',
    apercu: 'hud',
    epreuve: 'EOPN-015 · EOPN-010',
    titre: 'Pilotage tête haute',
    but: 'Tenir une trajectoire au vecteur vitesse.',
    echelon: null,
    reussite: null,
    historique: [],
    lancer: '4 missions',
  },
];

function Pupitre() {
  // raccourcis 1 à 4 : lancer un poste au clavier
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = Number(e.key);
      if (k >= 1 && k <= POSTES.length) document.getElementById(`pc-go-${POSTES[k - 1].id}`)?.click();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  return (
    <section className="pc-pup" aria-label="Pupitre d’entraînement">
      <div className="pc-pup-t">
        <span className="cap accent">Pupitre · S’entraîner</span>
        <span className="mono faint">TOUCHES 1 À 4 · DONNÉES D’EXEMPLE</span>
      </div>
      <div className="pc-grille">
        {POSTES.map((p, i) => (
          <Tuile key={p.id} p={p} n={i + 1} />
        ))}
      </div>
    </section>
  );
}

function Tuile({ p, n }: { p: Poste; n: number }) {
  const ref = useRef<HTMLElement>(null);
  const [joue, setJoue] = useState(false);
  // l'aperçu se joue une fois quand la tuile entre à l'écran, puis seulement au survol
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setJoue(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const calibre = p.echelon !== null;
  return (
    <article ref={ref} className={`pc-t tilt${joue ? ' joue' : ''}${calibre ? '' : ' vierge'}`} {...tiltHandlers()}>
      <div className="pc-apx" aria-hidden="true">
        <ApercuSvg type={p.apercu} />
      </div>
      <div className="pc-t-corps">
        <span className="mono pc-ep">{p.epreuve}</span>
        <h3 className="serif pc-t-titre">{p.titre}</h3>
        <p className="pc-but">{p.but}</p>
        {calibre ? (
          <div className="pc-mesures">
            <Echelon n={p.echelon!} />
            <div className="pc-m">
              <Readout valeur={p.reussite! * 100} format={(v) => `${Math.round(v)} %`} className="pc-m-v" />
              <span className="cap faint">Réussite</span>
            </div>
            <Spark valeurs={p.historique} />
          </div>
        ) : (
          <p className="pc-calib">
            <span className="cap accent">À calibrer</span> trois questions pour situer ton niveau, puis le pupitre s’ajuste.
          </p>
        )}
        <button
          id={`pc-go-${p.id}`}
          type="button"
          className="btn small press pc-go"
          onClick={() => (signal('lock'), telemetrie(`${calibre ? 'Lancé' : 'Calibrage'} · ${p.titre} · ${calibre ? p.lancer : '3 questions'}`, 'ok'))}
        >
          {calibre ? `Lancer · ${p.lancer}` : 'Calibrer · 1 min'}
          <kbd className="mono">{n}</kbd>
        </button>
      </div>
    </article>
  );
}

/** Échelon 1 à 5 en arc de cinq segments : se lit comme une jauge, pas comme une note. */
function Echelon({ n }: { n: number }) {
  const segs = [];
  for (let i = 0; i < 5; i++) {
    const a0 = Math.PI + (i / 5) * Math.PI + 0.05;
    const a1 = Math.PI + ((i + 1) / 5) * Math.PI - 0.05;
    const r = 26;
    segs.push(
      <path
        key={i}
        d={`M ${32 + r * Math.cos(a0)} ${32 + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${32 + r * Math.cos(a1)} ${32 + r * Math.sin(a1)}`}
        className={i < n ? 'on' : ''}
        style={{ animationDelay: `${i * 70}ms` }}
      />,
    );
  }
  return (
    <div className="pc-ech" role="img" aria-label={`Échelon ${n} sur 5`}>
      <svg viewBox="0 0 64 36">{segs}</svg>
      <span className="mono">ÉCH. {n}</span>
    </div>
  );
}

function Spark({ valeurs }: { valeurs: number[] }) {
  const w = 96;
  const h = 30;
  const pts = valeurs.map((v, i) => [(i / (valeurs.length - 1)) * (w - 6) + 3, h - 3 - v * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    <div className="pc-spark" role="img" aria-label={`Réussite des 7 dernières séances : ${valeurs.map((v) => Math.round(v * 100)).join(', ')} %`}>
      <svg viewBox={`0 0 ${w} ${h}`}>
        <line x1="0" x2={w} y1={h - 3 - 0.8 * (h - 6)} y2={h - 3 - 0.8 * (h - 6)} className="pc-cible" />
        <path d={d} pathLength={1} />
        <circle cx={lx} cy={ly} r="2.6" />
      </svg>
      <span className="cap faint">7 séances · cible 80 %</span>
    </div>
  );
}

/* Aperçus : le geste de l'exercice, en miniature. Immobiles au repos. */
function ApercuSvg({ type }: { type: Apercu }) {
  if (type === 'cadran') {
    const ticks = [];
    for (let i = 0; i < 50; i++) {
      const a = (i / 50) * Math.PI * 2;
      const r2 = i % 5 === 0 ? 33 : 36;
      ticks.push(<line key={i} x1={50 + 39 * Math.sin(a)} y1={50 - 39 * Math.cos(a)} x2={50 + r2 * Math.sin(a)} y2={50 - r2 * Math.cos(a)} />);
    }
    return (
      <svg viewBox="0 0 100 100" className="apx apx-cadran">
        <circle cx="50" cy="50" r="42" className="apx-fond" />
        <g className="apx-ticks">{ticks}</g>
        {Array.from({ length: 10 }, (_, i) => (
          <text key={i} x={50 + 26 * Math.sin((i / 10) * Math.PI * 2)} y={53.5 - 26 * Math.cos((i / 10) * Math.PI * 2)} textAnchor="middle">
            {i}
          </text>
        ))}
        <g className="apx-aig">
          <path d="M50 54 L50 16" />
        </g>
        <circle cx="50" cy="50" r="3" className="apx-axe" />
      </svg>
    );
  }
  if (type === 'carte')
    return (
      <svg viewBox="20 0 1200 1060" className="apx apx-carte">
        <path d={FRANCE_PATH} className="apx-fr" />
        <path d="M 360 300 L 840 860" className="apx-route" pathLength={1} />
        <circle cx="360" cy="300" r="22" className="apx-pt" />
        <circle cx="840" cy="860" r="22" className="apx-pt b" />
      </svg>
    );
  if (type === 'calcul')
    return (
      <svg viewBox="0 0 120 80" className="apx apx-calcul">
        <text x="60" y="32" textAnchor="middle" className="apx-op">
          25 × 48
        </text>
        <line x1="22" x2="98" y1="42" y2="42" className="apx-trait" />
        <text x="60" y="66" textAnchor="middle" className="apx-res">
          1 200
        </text>
      </svg>
    );
  return (
    <svg viewBox="0 0 120 90" className="apx apx-hud">
      <g className="apx-echelle">
        {[-30, -15, 0, 15, 30].map((y) => (
          <g key={y} transform={`translate(0 ${45 + y})`}>
            <path d={y === 0 ? 'M 0 0 H 120' : 'M 30 0 H 52 M 68 0 H 90'} className={y === 0 ? 'horizon' : ''} />
          </g>
        ))}
      </g>
      <g className="apx-fpm">
        <circle cx="60" cy="45" r="5" />
        <path d="M 47 45 H 55 M 65 45 H 73 M 60 40 V 34" />
      </g>
    </svg>
  );
}
