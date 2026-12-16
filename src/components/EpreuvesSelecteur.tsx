// Planche Épreuves, mode S'entraîner : une épreuve à la fois (révision S-4 · 4 du fil Design).
// Rail des 17 épreuves avec leur mini-jauge, puis la fiche de l'épreuve choisie : format vérifié, jauge réelle,
// leçons qui la servent (point lu / entamé / neuf) et TOUS les exercices de l'appli étiquetés pour elle.

import { useEffect, useMemo, useRef, useState } from 'react';
import { LigneJauge } from '../../design/stark/components/Preparation';
import { signal } from '../../design/stark/feedback';
import { FORMATS, PHASES, type Jauge } from '../../design/stark/preparation';
import { REGISTRE } from '../content/registry';
import { EPREUVES_BLANCHES } from '../engine/blanche';
import { useCarnet } from '../engine/carnet';
import { etatDe, useDecouverte } from '../engine/decouverte';
import { exercicesDe, lancerExercice, moduleDe, type Exercice } from '../engine/exercices';
import { lancerJauge, pourquoiNiveau, usePreparation } from '../engine/usePreparation';
import { consumeParam, go } from '../lib/router';
import { Icon, ICON_PATHS } from '../shell/icons';

const fr1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const CLE = 'eopn.epreuve-choisie';

/** Méthode : trois réflexes par épreuve, repris des fiches d'épreuve de l'appli. */
const METHODES: Record<string, string[]> = {
  'EOPN-001': ['Écris les écarts avant de deviner une suite.', 'Nomme chaque symbole pour ne plus relire la clé.', 'Une erreur coûte plus qu’une case sautée : rythme régulier.'],
  'EOPN-002': ['Lis la phrase entière avant les choix.', 'Repère le marqueur de temps : since, ago, yet, already.', 'Au-delà de 30 secondes, choisis et avance.'],
  'EOPN-011': ['Lis l’aiguille la plus lente d’abord.', 'Annonce l’unité avec la valeur.', 'Un coup d’œil, une valeur : ne reviens pas.'],
  'EOPN-012': ['Pose les unités avant de calculer.', 'Arrondis pour vérifier l’ordre de grandeur.', 'Une étape par ligne au brouillon.'],
  'EOPN-017': ['Réponds à voix haute, jamais dans ta tête.', 'Une idée, un exemple vécu, ce que tu en retiens.', 'Coche honnêtement la grille.'],
  'EOPN-018': ['Réponds à voix haute, jamais dans ta tête.', 'Une idée, un exemple vécu, ce que tu en retiens.', 'Sois constant : le psychologue recoupe.'],
  'EOPN-019': ['Chronomètre tes 5 minutes.', 'Plan en trois temps annoncé dès le début.', 'Termine par ce que tu veux faire, et pourquoi.'],
  'EOPN-020': ['Associe chaque base à ses appareils avant les noms d’escadrons.', 'Retiens les traditions d’un ou deux escadrons qui te parlent.', 'Vérifie la date : les implantations changent.'],
};

function choixInitial(jauges: Jauge[]): string {
  const e = consumeParam('e');
  if (e && jauges.some((j) => j.ref.id === e)) return e;
  const garde = localStorage.getItem(CLE);
  if (garde && jauges.some((j) => j.ref.id === garde)) return garde;
  return 'EOPN-001';
}

export function EpreuvesSelecteur({ onLecon }: { onLecon: (id: string) => void }) {
  const { jauges } = usePreparation();
  const { etats } = useCarnet();
  const lus = useDecouverte();
  const [id, setId] = useState(() => choixInitial(jauges));
  const j = jauges.find((x) => x.ref.id === id) ?? jauges[0];
  const choisir = (x: string) => {
    setId(x);
    localStorage.setItem(CLE, x);
    signal('tick');
  };

  const lecons = useMemo(
    () => [...REGISTRE.lecons.values()].filter((l) => l.eopn.includes(id)).sort((a, b) => a.niveau - b.niveau || a.titre.localeCompare(b.titre, 'fr')),
    [id],
  );
  const exos = useMemo(() => exercicesDe(id), [id]);
  const conseil = new Set(j.action?.cibles ?? []);
  const blanches = EPREUVES_BLANCHES.filter((b) => b.eopn.includes(id));
  const echelonDe = (x: Exercice) => {
    const skill = x.cle.split(':')[1];
    return etats[moduleDe(x)]?.skills[skill]?.echelon;
  };
  const generateurs = exos.filter((x) => x.genre === 'generateur');
  const banques = exos.filter((x) => x.genre === 'banque');
  const nLus = lecons.filter((l) => etatDe(lus, `lecon:${l.id}`) === 'lu').length;
  // Reprendre : la première leçon entamée, sinon la première jamais ouverte.
  const reprendre = lecons.find((l) => etatDe(lus, `lecon:${l.id}`) === 'entame') ?? lecons.find((l) => etatDe(lus, `lecon:${l.id}`) === 'neuf');

  // Sur iPhone le rail défile : l'épreuve choisie reste visible.
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const r = rail.current;
    const el = r?.querySelector<HTMLElement>('.es-puce.on');
    if (r && el && r.scrollWidth > r.clientWidth) r.scrollLeft = el.offsetLeft - r.clientWidth / 2 + el.clientWidth / 2;
  }, [id]);

  return (
    <div className="es es-app">
      <nav className="es-rail" aria-label="Choisir une épreuve" ref={rail}>
        {PHASES.map((p) => (
          <div key={p.id} className="es-groupe">
            <span className="cap faint es-groupe-t">
              {p.titre} <span className="es-groupe-l">· {p.lieu}</span>
            </span>
            <div className="es-puces">
              {jauges
                .filter((x) => x.ref.phase === p.id)
                .map((x) => (
                  <Puce key={x.ref.id} j={x} on={x.ref.id === id} onClick={() => choisir(x.ref.id)} />
                ))}
            </div>
          </div>
        ))}
      </nav>

      <section className="es-fiche" key={id} aria-live="polite">
        <header className="es-tete">
          <span className="mono faint">
            {j.ref.id} · <span className={`prep-statut s-${j.ref.statut}`}>{j.ref.statut === 'officiel' ? 'OFFICIEL' : 'SECONDAIRE'}</span> ·{' '}
            {PHASES.find((p) => p.id === j.ref.phase)?.titre.toUpperCase()}
          </span>
          <h2 className="serif es-h">{j.ref.nom}</h2>
          {FORMATS[j.ref.id] && <p className="es-format">{FORMATS[j.ref.id]}</p>}
        </header>

        {j.ref.suivi === 'hors-appli' ? (
          <p className="muted es-hors">
            Cette épreuve se prépare hors de l’appli : l’appli n’invente pas de barème.{j.ref.seuil ? ` Repère secondaire : ${j.ref.seuil.texte}.` : ''}
          </p>
        ) : (
          <div className="es-jauge">
            <LigneJauge jauge={j} onLancer={() => lancerJauge(j)} onPourquoi={() => pourquoiNiveau(j)} />
          </div>
        )}

        {METHODES[id] && (
          <ol className="es-methode">
            {METHODES[id].map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ol>
        )}

        <div className="es-cols">
          <section className="es-col">
            <div className="es-col-t">
              <span className="cap">Découvrir</span>
              <span className="mono faint">{lecons.length ? `${nLus}/${lecons.length} lue${nLus > 1 ? 's' : ''}` : '0 leçon'}</span>
            </div>
            {lecons.length ? (
              <>
                {reprendre && (
                  <button type="button" className="es-reprendre press" onClick={() => onLecon(reprendre.id)}>
                    <span className="cap accent">{etatDe(lus, `lecon:${reprendre.id}`) === 'entame' ? 'Reprendre' : 'Commencer'}</span>
                    <span>{reprendre.titre}</span>
                    <Icon d={ICON_PATHS.fleche} size={18} width={2} />
                  </button>
                )}
                <ol className="es-lecons">
                  {lecons.map((l) => {
                    const lu = etatDe(lus, `lecon:${l.id}`);
                    return (
                      <li key={l.id} className={lu}>
                        <i className={`sv-pt ${lu}`} aria-label={lu === 'lu' ? 'lue' : lu === 'entame' ? 'entamée' : 'jamais ouverte'} />
                        <button type="button" className="es-lecon-b" onClick={() => onLecon(l.id)}>
                          {l.titre}
                        </button>
                        <span className="mono faint">{l.dureeMin} min</span>
                      </li>
                    );
                  })}
                </ol>
              </>
            ) : (
              <p className="faint es-vide">Aucune leçon rattachée à cette épreuve pour l’instant.</p>
            )}
          </section>

          <section className="es-col">
            <div className="es-col-t">
              <span className="cap">S’entraîner</span>
              <span className="mono faint">
                {exos.length} exercice{exos.length > 1 ? 's' : ''}
              </span>
            </div>
            {blanches.map((b) => (
              <button key={b.id} type="button" className="es-blanche press" onClick={() => go('blanche', { epreuve: b.id })}>
                <span className="cap accent">Épreuve blanche</span>
                <span>{b.titre}</span>
                <span className="mono faint">
                  {Math.round(b.tests.reduce((s, t) => s + t.dureeS, 0) / 60)} min · {b.tests.reduce((s, t) => s + t.n, 0)} questions · composition proposée
                </span>
              </button>
            ))}
            {generateurs.length > 0 && <Groupe titre="Générateurs · séries infinies" exos={generateurs} conseil={conseil} echelonDe={echelonDe} />}
            {banques.length > 0 && <Groupe titre="Banques sourcées" exos={banques} conseil={conseil} echelonDe={echelonDe} decale={generateurs.length} />}
            {!exos.length && <p className="faint es-vide">Pas d’exercice dans l’appli pour cette épreuve.</p>}
          </section>
        </div>
      </section>
    </div>
  );
}

function Groupe({ titre, exos, conseil, echelonDe, decale = 0 }: { titre: string; exos: Exercice[]; conseil: Set<string>; echelonDe: (x: Exercice) => number | undefined; decale?: number }) {
  return (
    <div className="es-groupe-exos">
      <span className="mono faint es-groupe-x">{titre.toUpperCase()}</span>
      <div className="es-exos">
        {exos.map((x, k) => {
          const e = echelonDe(x);
          const c = conseil.has(x.cle) && x.route !== 'escadrons';
          return (
            <button
              key={`${x.route}:${x.train}`}
              type="button"
              className={`es-exo press${c ? ' conseil' : ''}`}
              style={{ ['--k' as string]: Math.min(k + decale, 12) }}
              onClick={() => lancerExercice(x)}
              title={x.quoi || undefined}
            >
              <span className="es-exo-t">
                <span className="es-exo-n">{x.nom}</span>
                {x.quoi && <span className="es-exo-q">{x.quoi.split(/(?<=\.)\s/)[0]}</span>}
              </span>
              <span className="mono faint es-exo-m">
                {c ? <span className="accent">Conseillé</span> : e !== undefined ? `Éch. ${fr1(e)}` : x.n ? `${x.n} q.` : 'Nouveau'}
              </span>
            </button>
          );
        })}
      </div>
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
      aria-label={`${j.ref.court}, ${j.ref.id}${j.echelon !== null ? `, échelon ${fr1(j.echelon)}` : hors ? ', hors appli' : ', pas encore mesurée'}`}
    >
      <span className="es-puce-n">{j.ref.court}</span>
      <span className="es-puce-b" aria-hidden="true">
        {j.echelon !== null && <span style={{ width: `${((j.echelon - 1) / 4) * 100}%` }} />}
      </span>
      <span className="mono es-puce-v">{hors ? 'hors' : j.echelon === null ? '—' : fr1(j.echelon)}</span>
    </button>
  );
}
