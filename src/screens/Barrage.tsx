// Barrage (générateur, spec du fil Épreuves) : barrer les cibles d'une planche sous le chrono.
// La planche reste visible à la correction : omissions, fausses alarmes, justes.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { BARRAGE, corriger, makePlanche, type BarrageBilan } from '../gen/barrage';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './barrage.css';
import './codage.css';
import './vol.css';

/** Case de la planche : caractère, ou signe de l'échelon 4 (carré, trait à un coin, point). */
export function Signe({ v }: { v: string }) {
  if (!v.startsWith('s:')) return <span className="bar-c">{v}</span>;
  const [, coin, point] = v.split(':');
  const T: Record<string, string> = { hd: 'M16 8 L20 4', hg: 'M8 8 L4 4', bd: 'M16 16 L20 20', bg: 'M8 16 L4 20' };
  return (
    <svg className="bar-s" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="8" height="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d={T[coin]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {point === '1' && <circle cx="12" cy="12" r="1.4" fill="currentColor" />}
    </svg>
  );
}

export function BarrageRun({ route, onExit }: { route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills.barrage?.echelon ?? 1);
  const petit = typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches;
  const p = useMemo(() => makePlanche(echelon, newSeed(), petit ? 10 : 14, petit ? 12 : 14), [echelon, petit]);
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [barrees, setBarrees] = useState<Set<number>>(new Set());
  const [bilan, setBilan] = useState<BarrageBilan | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(0);
  const started = useRef(false);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'go') return;
    t0.current = Date.now();
    setNow(Date.now());
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, [phase]);

  const ecoule = phase === 'go' && t0.current ? (now - t0.current) / 1000 : 0;
  const reste = Math.max(0, p.dureeS - ecoule);

  const terminer = useCallback(() => {
    const duree = Math.min(p.dureeS, Math.max(1, (Date.now() - t0.current) / 1000));
    const b = corriger(p, barrees, duree);
    setBilan(b);
    setPhase('fin');
    record({
      module: 'banque',
      skill: 'barrage',
      itemKey: p.key,
      eopn: BARRAGE.eopn,
      format: 'sprint',
      echelon: p.echelon,
      seed: p.seed,
      reponse: `J ${b.J} · O ${b.O} · F ${b.F}`,
      resultat: b.exactitude >= 0.8 && b.F < 4 ? 'juste' : 'faux',
      tempsMs: Math.round(duree * 1000),
      revision: false,
      ...(b.piege ? { piege: b.piege } : {}),
      sprint: { tentes: b.J + b.O, justes: b.J, debit: Math.round(b.rendement * 10) / 10, monte: b.monte, descend: b.descend },
    });
    signal('fin');
  }, [p, barrees, record]);

  useEffect(() => {
    if (phase === 'go' && reste <= 0) terminer();
  }, [phase, reste, terminer]);

  const toggle = (i: number) => {
    if (phase !== 'go') return;
    setBarrees((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  };

  const fermer = async () => {
    await closeSeance();
    onExit();
  };

  const etat = (i: number) => {
    if (phase !== 'fin') return barrees.has(i) ? ' barree' : '';
    const c = p.cases[i];
    const b = barrees.has(i);
    return c.cible ? (b ? ' juste' : ' omise') : b ? ' fausse' : '';
  };

  return (
    <Shell route={route} focus>
      <div className={`vol bar${phase === 'go' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => (phase === 'go' ? terminer() : fermer())}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">BARRAGE · ÉCHELON {p.echelon}</span>
          <span className={`mono route-count${reste < 10 && phase === 'go' ? ' late' : ''}`}>{phase === 'fin' ? 'FIN' : `${Math.ceil(phase === 'go' ? reste : p.dureeS)} S`}</span>
        </div>

        <div className="bar-consigne">
          <p className="serif bar-q">{p.consigne}</p>
          {p.echelon < 5 ? (
            <span className="bar-cibles">
              <span className="mono muted">CIBLE{p.cibles.length > 1 ? 'S' : ''}</span>
              {p.cibles.map((c) => (
                <span key={c} className="bar-cible">
                  <Signe v={c} />
                </span>
              ))}
            </span>
          ) : (
            <span className="mono muted">EX. : A 4 · E 8 · U 2 SONT DES CIBLES ; K 6 ET A 3 N’EN SONT PAS</span>
          )}
        </div>

        {phase === 'pret' ? (
          <div className="bar-pret">
            <p className="feedback-text">
              {p.nCibles > 0 ? `${p.cols * p.rows} cases, ${p.dureeS} s. ` : ''}Touche une case pour la barrer, retouche pour annuler. Balaye en Z, ligne par ligne, sans revenir en arrière.
            </p>
            <button type="button" className="btn" onClick={() => setPhase('go')}>
              Commencer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        ) : (
          <div className={`bar-grille${phase === 'fin' ? ' fin' : ''}`} style={{ ['--c' as string]: p.cols }} role="grid" aria-label="Planche">
            {p.cases.map((c, i) => (
              <button key={i} type="button" className={`bar-case${etat(i)}`} onPointerDown={(e) => (e.preventDefault(), toggle(i))} aria-pressed={barrees.has(i)}>
                <Signe v={c.v} />
              </button>
            ))}
          </div>
        )}

        {phase === 'go' && (
          <div className="launch-row bar-actions">
            <button type="button" className="btn ghost small" onClick={terminer}>
              J’ai fini
            </button>
          </div>
        )}

        {phase === 'fin' && bilan && (
          <div className="bar-bilan rise">
            <div className="cod-kpi bar-kpi">
              <div>
                <span className="mono muted">EXACTITUDE</span>
                <b className="serif">{Math.round(bilan.exactitude * 100)} %</b>
                <span className="mono muted">
                  {bilan.J} BARRÉES SUR {bilan.J + bilan.O} · CIBLE 95 %
                </span>
              </div>
              <div>
                <span className="mono muted">FAUSSES ALARMES</span>
                <b className="serif">{bilan.F}</b>
                <span className="mono muted">CIBLE ≤ 1</span>
              </div>
              <div>
                <span className="mono muted">RENDEMENT</span>
                <b className="serif">{bilan.rendement.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</b>
                <span className="mono muted">(JUSTES − FAUSSES) / MIN</span>
              </div>
            </div>
            <p className="bar-legende mono">
              <span className="l-juste">JUSTE</span> <span className="l-omise">OMISE</span> <span className="l-fausse">FAUSSE ALARME</span>
              {bilan.O > 0 && ` · OMISSIONS : ${omissionsTexte(bilan.omissionsParLigne)}`}
            </p>
            <p className="feedback-text attention">
              {bilan.monte ? 'Échelon suivant en vue. ' : bilan.descend ? 'On redescend d’un cran : vise l’exactitude avant la vitesse. ' : ''}
              Méthode : balaye en Z, ligne par ligne, sans revenir en arrière ; un retour en arrière coûte plus que l’omission qu’il rattrape.
            </p>
            <p className="source-line mono">APPROXIMATION D’ENTRAÎNEMENT : LE FORMAT EXACT DU TAMI-C N’EST PAS PUBLIÉ · SEUILS PROVISOIRES</p>
            <button type="button" className="btn" onClick={fermer}>
              Terminer
            </button>
          </div>
        )}
      </div>
    </Shell>
  );
}

function omissionsTexte(parLigne: number[]): string {
  const n = parLigne.length;
  const tiers = [0, 1, 2].map((k) => parLigne.slice(Math.floor((k * n) / 3), Math.floor(((k + 1) * n) / 3)).reduce((a, b) => a + b, 0));
  return `${tiers[0]} EN HAUT, ${tiers[1]} AU MILIEU, ${tiers[2]} EN BAS`;
}
