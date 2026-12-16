import { useEffect, useMemo, useRef, useState } from 'react';
import type { Module } from '../../../src/engine/types';
import { demanderJarvis, telemetrie } from '../../stark/components';
import { LigneJauge } from '../../stark/components/Preparation';
import { signal } from '../../stark/feedback';
import { FORMATS, PHASES, preparation, type Jauge } from '../../stark/preparation';
import blanches from '../data/epreuves-blanches.json';
import { leconsDe } from '../data/contenu';
import { AUJOURDHUI, CALIBRAGE, journalExemple, NOMS } from '../data/journal-exemple';

// Planche Épreuves refaite : une épreuve à la fois. Le rail du haut choisit l'épreuve (avec sa mini-jauge) ;
// en dessous, ce qui est officiel, la jauge, les leçons qui la servent et les exercices qui l'entraînent.

/** Exercices de l'appli rattachés à chaque épreuve (noms des générateurs et banques de main, 15/12). */
const EXERCICES: Record<string, string[]> = {
  'EOPN-001': [
    'Suites de nombres et de lettres',
    'Matrices',
    'Rotation mentale',
    'Patrons de cube',
    'Codage',
    'Barrage',
    'Comparaison de chaînes',
    'Analogies verbales',
  ],
  'EOPN-002': ['Temps verbaux', 'Structures', 'Prépositions', 'Vocabulaire', 'Anglais aéronautique', 'Compréhension écrite'],
  'EOPN-009': ['Palonnier'],
  'EOPN-010': ['Attitude inverse', 'Sens du virage', 'Rotation mentale'],
  'EOPN-011': ['Lecture rapide des cadrans', 'Lecture flash du HUD'],
  'EOPN-012': ['Problèmes', 'Conversions aéronautiques', 'Temps et carburant', 'Estimer une distance'],
  'EOPN-013': ['Multitâche'],
  'EOPN-014': ['Salle d’opérations'],
  'EOPN-015': ['Pilotage tête haute', 'Poursuite'],
  'EOPN-017': ['Oral : questions de jury'],
  'EOPN-018': ['Oral : questions de jury'],
  'EOPN-019': ['Oral : présentation de 5 min', 'Placer une base'],
  'EOPN-020': ['Qui suis-je (escadrons)', 'Lire une désignation', 'Identification d’appareils', 'Culture AAE'],
};

const fr1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function EpreuvesSel() {
  const jauges = useMemo(() => {
    const { tentatives, dues } = journalExemple();
    return preparation(tentatives, dues, AUJOURDHUI, { nomDe: (m: Module, s: string) => NOMS[`${m}:${s}`] ?? s, calibrage: CALIBRAGE });
  }, []);
  const [id, setId] = useState('EOPN-012');
  const j = jauges.find((x) => x.ref.id === id)!;
  const lecons = leconsDe(id);
  const blanche = blanches.epreuves.find((b) => b.eopn.includes(id));
  // Sur iPhone le rail défile : l'épreuve choisie reste visible.
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = rail.current?.querySelector<HTMLElement>('.es-puce.on');
    if (el && rail.current && rail.current.scrollWidth > rail.current.clientWidth)
      rail.current.scrollLeft = el.offsetLeft - rail.current.clientWidth / 2 + el.clientWidth / 2;
  }, [id]);

  return (
    <div className="es">
      <nav className="es-rail" aria-label="Choisir une épreuve" ref={rail}>
        {PHASES.map((p) => (
          <div key={p.id} className="es-groupe">
            <span className="cap faint es-groupe-t">{p.titre}</span>
            <div className="es-puces">
              {jauges
                .filter((x) => x.ref.phase === p.id)
                .map((x) => (
                  <Puce key={x.ref.id} j={x} on={x.ref.id === id} onClick={() => (setId(x.ref.id), signal('tick'))} />
                ))}
            </div>
          </div>
        ))}
      </nav>

      <section className="es-fiche" key={id}>
        <header className="es-tete">
          <span className="mono faint">
            {j.ref.id} · <span className={`prep-statut s-${j.ref.statut}`}>{j.ref.statut === 'officiel' ? 'OFFICIEL' : 'SECONDAIRE'}</span> ·{' '}
            {PHASES.find((p) => p.id === j.ref.phase)?.titre.toUpperCase()}
          </span>
          <h2 className="serif es-h">{j.ref.nom}</h2>
          <p className="es-format">{FORMATS[j.ref.id]}</p>
        </header>

        {j.ref.suivi === 'hors-appli' ? (
          <p className="muted es-hors">
            Cette épreuve se prépare hors de l’appli : l’appli n’invente pas de barème. {j.ref.seuil && `Repère secondaire : ${j.ref.seuil.texte}.`}
          </p>
        ) : (
          <div className="es-jauge">
            <LigneJauge
              jauge={j}
              onLancer={() => telemetrie(`${j.ref.id} · ${j.action?.libelle ?? ''}`, 'ok')}
              onPourquoi={() => demanderJarvis({ question: `Explique mon niveau en ${j.ref.court} (${j.ref.id}) et ce que je dois travailler.` })}
            />
          </div>
        )}

        <div className="es-cols">
          <section className="es-col">
            <div className="es-col-t">
              <span className="cap">Découvrir</span>
              <span className="mono faint">
                {lecons.length} leçon{lecons.length > 1 ? 's' : ''}
              </span>
            </div>
            {lecons.length ? (
              <ol className="es-lecons">
                {lecons.map((l) => (
                  <li key={l.id} className={l.lu}>
                    <i className={`sv-pt ${l.lu}`} />
                    <span>{l.titre}</span>
                    <span className="mono faint">{l.dureeMin ? `${l.dureeMin} min` : ''}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="faint es-vide">Aucune leçon rattachée pour l’instant.</p>
            )}
          </section>
          <section className="es-col">
            <div className="es-col-t">
              <span className="cap">S’entraîner</span>
              <span className="mono faint">
                {(EXERCICES[id] ?? []).length} exercice{(EXERCICES[id] ?? []).length > 1 ? 's' : ''}
              </span>
            </div>
            {(EXERCICES[id] ?? []).length ? (
              <div className="es-exos">
                {(EXERCICES[id] ?? []).map((e, k) => (
                  <button key={e} type="button" className="es-exo press" style={{ ['--k' as string]: k }} onClick={() => telemetrie(`Lancé · ${e}`, 'ok')}>
                    <span>{e}</span>
                    <span className="mono faint">Lancer</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="faint es-vide">Pas d’exercice dans l’appli.</p>
            )}
            {blanche && (
              <a className="es-blanche press" href="#blanche">
                <span className="cap accent">Épreuve blanche</span>
                <span>{blanche.titre}</span>
                <span className="mono faint">{Math.round(blanche.composition.dureeTotaleS / 60)} min · composition proposée</span>
              </a>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}

function Puce({ j, on, onClick }: { j: Jauge; on: boolean; onClick: () => void }) {
  const hors = j.ref.suivi === 'hors-appli';
  return (
    <button
      type="button"
      className={`es-puce press${on ? ' on' : ''}${hors ? ' hors' : ''} m-${j.mesure}`}
      onClick={onClick}
      aria-pressed={on}
      aria-label={`${j.ref.court}, ${j.ref.id}${j.echelon !== null ? `, échelon ${fr1(j.echelon)}` : ''}`}
    >
      <span className="es-puce-n">{j.ref.court}</span>
      <span className="es-puce-b" aria-hidden="true">
        {j.echelon !== null && <span style={{ width: `${((j.echelon - 1) / 4) * 100}%` }} />}
      </span>
      <span className="mono es-puce-v">{hors ? 'hors' : j.echelon === null ? '—' : fr1(j.echelon)}</span>
    </button>
  );
}
