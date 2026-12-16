import { useEffect, useMemo, useRef, useState } from 'react';
import { Pourquoi, Readout, telemetrie } from '../../stark/components';
import { signal } from '../../stark/feedback';
import blanches from '../data/epreuves-blanches.json';

// Planche « Épreuve blanche » : briefing → tests enchaînés au chrono, sans correction → débriefing noté.
// Composition et règles : fil 08 Épreuves (/mnt/project-files/epreuves/epreuves-blanches.json, copié dans data/).
// La maquette joue une DÉMO COURTE (2 tests, 150 s) avec des items générés ici, justes par construction.

type Epreuve = (typeof blanches.epreuves)[number];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const largeur = (x: number) => `${Math.round(x * 100)}%`;

/* ---------- Items de démonstration (générés, réponse calculée) ---------- */
interface Item {
  enonce: string;
  choix: string[];
  bonne: number;
  /** étiquette du piège de chaque choix faux (même index que choix) */
  pieges: (string | null)[];
  explication: string;
}
interface Test {
  id: string;
  titre: string;
  dureeS: number;
  consigne: string;
  items: Item[];
}

function hasard(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
}
function melange(choix: { v: string; piege: string | null }[], r: () => number) {
  const c = [...choix];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}
function item(enonce: string, juste: number, faux: [number, string][], explication: string, r: () => number): Item {
  const vus = new Set([juste]);
  const leurres = faux.filter(([v]) => !vus.has(v) && (vus.add(v), true)).slice(0, 3);
  const c = melange([{ v: juste.toLocaleString('fr-FR'), piege: null }, ...leurres.map(([v, p]) => ({ v: v.toLocaleString('fr-FR'), piege: p }))], r);
  return { enonce, choix: c.map((x) => x.v), bonne: c.findIndex((x) => x.piege === null), pieges: c.map((x) => x.piege), explication };
}

function testArithmetique(seed: number): Test {
  const r = hasard(seed);
  const n = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const items: Item[] = [];
  for (let k = 0; k < 6; k++) {
    const t = k % 3;
    if (t === 0) {
      const a = n(23, 89);
      const b = n(3, 9);
      // retenue des unités oubliée : 57 × 8 → 40 dizaines + 6 = 406 au lieu de 456
      const sansRetenue = Math.floor(a / 10) * b * 10 + (((a % 10) * b) % 10);
      items.push(
        item(
          `${a} × ${b} = ?`,
          a * b,
          [
            [sansRetenue, 'retenue oubliée'],
            [a * b + b, 'table décalée d’un rang'],
            [a * b - 10, 'erreur sur les dizaines'],
          ],
          `${a} × ${b} = ${Math.floor(a / 10) * 10} × ${b} + ${a % 10} × ${b} = ${Math.floor(a / 10) * 10 * b} + ${(a % 10) * b}.`,
          r,
        ),
      );
    } else if (t === 1) {
      const p = [15, 20, 25, 30, 40][n(0, 4)];
      const base = n(3, 12) * 20;
      items.push(
        item(
          `${p} % de ${base} = ?`,
          (p * base) / 100,
          [
            [(p * base) / 10, 'virgule décalée'],
            [base - p, 'soustraction au lieu du pourcentage'],
            [(p * base) / 100 + 10, 'arrondi hâtif'],
          ],
          `${p} % = ${p}/100 : ${base} × ${p} / 100 = ${(p * base) / 100}.`,
          r,
        ),
      );
    } else {
      const b = n(4, 9);
      const q = n(12, 48);
      items.push(
        item(
          `${b * q} ÷ ${b} = ?`,
          q,
          [
            [q + 1, 'quotient approché'],
            [q - 1, 'quotient approché'],
            [q * 10, 'zéro en trop'],
          ],
          `${b} × ${q} = ${b * q}, donc ${b * q} ÷ ${b} = ${q}.`,
          r,
        ),
      );
    }
  }
  return {
    id: 'arithmetique',
    titre: 'Arithmétique',
    dureeS: 75,
    consigne: 'Calcul de tête, sans brouillon. Une seule réponse juste. Pas de retour en arrière.',
    items,
  };
}

function testSuites(seed: number): Test {
  const r = hasard(seed);
  const n = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const items: Item[] = [];
  for (let k = 0; k < 5; k++) {
    const t = k % 3;
    let s: number[];
    let juste: number;
    let faux: [number, string][];
    let expl: string;
    if (t === 0) {
      const d = n(3, 9);
      const u = n(2, 30);
      s = [0, 1, 2, 3, 4].map((i) => u + i * d);
      juste = u + 5 * d;
      faux = [
        [juste + 1, 'écart mal lu'],
        [juste - d + 1, 'dernier terme recopié'],
        [juste + d, 'un terme sauté'],
      ];
      expl = `Écart constant de +${d} : ${s[4]} + ${d} = ${juste}.`;
    } else if (t === 1) {
      const q = n(2, 3);
      const u = n(1, 4);
      s = [0, 1, 2, 3, 4].map((i) => u * q ** i);
      juste = u * q ** 5;
      faux = [
        [s[4] + (s[4] - s[3]), 'écart additif au lieu du facteur'],
        [juste + q, 'facteur mal appliqué'],
        [s[4] * (q + 1), 'facteur mal lu'],
      ];
      expl = `Chaque terme est multiplié par ${q} : ${s[4]} × ${q} = ${juste}.`;
    } else {
      const a = n(4, 9);
      const b = n(1, 3);
      const u = n(5, 20);
      s = [u];
      for (let i = 1; i < 5; i++) s.push(s[i - 1] + (i % 2 ? a : -b));
      juste = s[4] + a;
      faux = [
        [s[4] - b, 'alternance inversée'],
        [s[4] + a - b, 'deux pas d’un coup'],
        [s[4] + a + 1, 'écart mal lu'],
      ];
      expl = `Alternance +${a}, −${b} : le 6e terme suit un +${a}, ${s[4]} + ${a} = ${juste}.`;
    }
    items.push(item(`${s.join(' · ')} · ?`, juste, faux, expl, r));
  }
  return { id: 'raisonnement', titre: 'Raisonnement · suites', dureeS: 75, consigne: 'Trouve le terme suivant. Nomme la relation avant de choisir.', items };
}

/* ---------- Journal de l'épreuve ---------- */
interface Rep {
  test: number;
  item: number;
  choix: number | null; // null = non traité
  ms: number;
}
interface Resultat {
  date: string;
  parTest: { id: string; justes: number; total: number }[];
}
const CLE = 'eopn.design.blanche';

type Phase = { k: 'briefing' } | { k: 'consigne'; t: number } | { k: 'item'; t: number; i: number } | { k: 'debrief' };

export function Blanche() {
  const [phase, setPhase] = useState<Phase>({ k: 'briefing' });
  const [graine, setGraine] = useState(20261216);
  const tests = useMemo(() => [testArithmetique(graine), testSuites(graine + 7)], [graine]);
  const [reps, setReps] = useState<Rep[]>([]);
  const [reste, setReste] = useState(0);
  const debutItem = useRef(0);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  });
  const [precedent] = useState<Resultat | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLE) ?? 'null');
    } catch {
      return null;
    }
  });

  // Pendant l'épreuve : JARVIS, sélection et aides masqués (voir .en-epreuve dans stark.css).
  useEffect(() => {
    const en = phase.k === 'consigne' || phase.k === 'item';
    document.body.toggleAttribute('data-epreuve', en);
    return () => document.body.removeAttribute('data-epreuve');
  }, [phase.k]);

  // Chrono du test en cours : à zéro, les items restants sont « non traités » et on passe au test suivant.
  const enTest = phase.k === 'item' ? phase.t : -1;
  useEffect(() => {
    if (enTest < 0) return;
    const fin = performance.now() + reste * 1000;
    const id = setInterval(() => {
      const r = (fin - performance.now()) / 1000;
      if (r <= 0) {
        clearInterval(id);
        setReste(0);
        const p = phaseRef.current;
        if (p.k !== 'item') return;
        setReps((rs) => [...rs, ...tests[p.t].items.slice(p.i).map((_, j) => ({ test: p.t, item: p.i + j, choix: null, ms: 0 }))]);
        setPhase(p.t + 1 < tests.length ? { k: 'consigne', t: p.t + 1 } : { k: 'debrief' });
      } else setReste(r);
    }, 200);
    return () => clearInterval(id);
    // le chrono ne redémarre qu'au changement de test
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enTest]);

  const demarrerTest = (t: number) => {
    setReste(tests[t].dureeS);
    debutItem.current = performance.now();
    setPhase({ k: 'item', t, i: 0 });
  };
  const repondre = (choix: number) => {
    if (phase.k !== 'item') return;
    const { t, i } = phase;
    const ms = Math.round(performance.now() - debutItem.current); // mesuré avant de relancer le compteur
    setReps((rs) => [...rs, { test: t, item: i, choix, ms }]);
    debutItem.current = performance.now();
    if (i + 1 < tests[t].items.length) setPhase({ k: 'item', t, i: i + 1 });
    else if (t + 1 < tests.length) setPhase({ k: 'consigne', t: t + 1 });
    else setPhase({ k: 'debrief' });
  };

  // Clavier pendant un item : 1 à 4.
  useEffect(() => {
    if (phase.k !== 'item') return;
    const f = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 4) repondre(n - 1);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  if (phase.k === 'briefing') return <Briefing tests={tests} onCommencer={() => (setReps([]), setPhase({ k: 'consigne', t: 0 }))} />;
  if (phase.k === 'consigne')
    return (
      <Consigne test={tests[phase.t]} rang={phase.t} total={tests.length} onGo={() => demarrerTest(phase.t)} onAbandon={() => setPhase({ k: 'briefing' })} />
    );
  if (phase.k === 'item') {
    const test = tests[phase.t];
    const it = test.items[phase.i];
    return (
      <div className="bl bl-epreuve chrono" aria-label="Épreuve en cours">
        <div className="bl-barre">
          <span className="mono">
            TEST {phase.t + 1}/{tests.length} · {test.titre.toUpperCase()}
          </span>
          <span className="mono">
            ITEM {phase.i + 1}/{test.items.length}
          </span>
          <span className={`mono bl-temps${reste < 15 ? ' fin' : ''}`} aria-live="off">
            {fmt(reste)}
          </span>
        </div>
        <div className="bl-jauge" aria-hidden="true">
          <span style={{ width: `${(reste / test.dureeS) * 100}%` }} />
        </div>
        <div className="bl-item">
          <p className="mono bl-enonce">{it.enonce}</p>
          <div className="bl-choix">
            {it.choix.map((c, k) => (
              <button key={k} type="button" className="bl-c" onClick={() => repondre(k)}>
                <kbd className="mono">{k + 1}</kbd>
                <span className="mono">{c}</span>
              </button>
            ))}
          </div>
          <p className="mono faint bl-regle">Pas de correction avant la fin · pas de retour en arrière · touches 1 à 4</p>
        </div>
      </div>
    );
  }
  return <Debrief tests={tests} reps={reps} precedent={precedent} onRejouer={() => (setGraine((g) => g + 101), setPhase({ k: 'briefing' }))} />;
}

/* ---------- Briefing ---------- */
function Briefing({ tests, onCommencer }: { tests: Test[]; onCommencer: () => void }) {
  const [choix, setChoix] = useState<Epreuve['id']>('blanc-tami-c');
  const e = blanches.epreuves.find((x) => x.id === choix)!;
  const parties = e.composition.parties as {
    test?: string;
    competence?: string;
    competences?: string[];
    nbItems?: number | string;
    nbQuestions?: number;
    dureeS?: number;
  }[];
  return (
    <div className="bl">
      <header className="bl-tete">
        <span className="cap accent">Épreuve blanche · conditions du jour J</span>
        <h2 className="serif bl-h">Tout enchaîner, corriger à la fin.</h2>
        <p className="muted bl-p">
          Un chrono par test, aucune correction pendant l’épreuve, pas de retour en arrière. JARVIS se tait jusqu’au débriefing. Ton échelon est figé : pas
          d’adaptation en cours.
        </p>
      </header>

      <div className="bl-cartes" role="radiogroup" aria-label="Épreuve blanche">
        {blanches.epreuves.map((x) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={x.id === choix}
            className={`bl-carte press${x.id === choix ? ' on' : ''}`}
            onClick={() => (setChoix(x.id), signal('tick'))}
          >
            <span className="mono faint">{x.eopn.join(' · ')}</span>
            <span className="bl-carte-t">{x.titre}</span>
            <span className="mono bl-carte-d">{Math.round(x.composition.dureeTotaleS / 60)} min</span>
          </button>
        ))}
      </div>

      <section className="bl-compo">
        <div className="bl-compo-t">
          <span className="cap">Composition</span>
          <span className="prep-statut s-secondaire mono">PROPOSITION · RIEN N’EST PUBLIÉ</span>
        </div>
        <ol className="bl-parties">
          {parties.map((p, i) => (
            <li key={i}>
              <span className="mono faint">{i + 1}</span>
              <span>{p.test ?? p.competence ?? p.competences?.join(', ')}</span>
              <span className="mono">{p.nbItems ?? p.nbQuestions}</span>
              <span className="mono faint">{p.dureeS ? fmt(p.dureeS) : ''}</span>
            </li>
          ))}
        </ol>
        <p className="mono faint bl-note">
          Officiel (vérifié le 10/12/2026) :{' '}
          {'nbQuestions' in e.officiel ? `${e.officiel.nbQuestions} questions en ${Math.round((e.officiel.dureeS ?? 0) / 60)} min. ` : ''}
          {'tests' in e.officiel && Array.isArray(e.officiel.tests) ? `${e.officiel.tests.length} tests. ` : ''}
          Barème, seuils et durées par test : non publiés. Score affiché en %, jamais une note sur 20.
        </p>
      </section>

      <div className="bl-go">
        <button type="button" className="btn press" onClick={onCommencer}>
          Démo courte · {tests.length} tests · {fmt(tests.reduce((s, t) => s + t.dureeS, 0))}
        </button>
        <span className="mono faint">
          MAQUETTE : la démo enchaîne {tests.map((t) => t.titre.toLowerCase()).join(' puis ')}. Dans l’appli, l’épreuve choisie, en entier.
        </span>
      </div>
    </div>
  );
}

/* ---------- Consigne entre deux tests (30 s, sautable) ---------- */
function Consigne({ test, rang, total, onGo, onAbandon }: { test: Test; rang: number; total: number; onGo: () => void; onAbandon: () => void }) {
  const [s, setS] = useState(30);
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setS((x) => x - 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (s <= 0) onGo();
  }, [s, onGo]);
  return (
    <div className="bl bl-epreuve chrono">
      <div className="bl-barre">
        <span className="mono">
          TEST {rang + 1}/{total}
        </span>
        <span className="mono">CONSIGNE</span>
        <span className="mono bl-temps">{fmt(s)}</span>
      </div>
      <div className="bl-item bl-consigne">
        <span className="cap accent">{test.titre}</span>
        <p className="bl-consigne-p">{test.consigne}</p>
        <p className="mono faint">
          {test.items.length} items · {fmt(test.dureeS)} · le chrono part quand tu commences
        </p>
        <div className="bl-go">
          <button type="button" className="btn" onClick={onGo}>
            Commencer le test
          </button>
          {confirmer ? (
            <button type="button" className="btn ghost small" onClick={onAbandon}>
              Confirmer l’abandon
            </button>
          ) : (
            <button type="button" className="btn ghost small" onClick={() => setConfirmer(true)}>
              Abandonner
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Débriefing ---------- */
function Debrief({ tests, reps, precedent, onRejouer }: { tests: Test[]; reps: Rep[]; precedent: Resultat | null; onRejouer: () => void }) {
  const parTest = tests.map((t, ti) => {
    const rs = reps.filter((r) => r.test === ti);
    const traites = rs.filter((r) => r.choix !== null);
    const justes = rs.filter((r) => r.choix === t.items[r.item].bonne).length;
    const tempsMoyen = traites.length ? traites.reduce((s, r) => s + r.ms, 0) / traites.length / 1000 : 0;
    const dureeReelle = traites.reduce((s, r) => s + r.ms, 0) / 1000;
    return {
      t,
      justes,
      total: t.items.length,
      nonTraites: t.items.length - traites.length,
      tempsMoyen,
      cible: t.dureeS / t.items.length,
      debit: dureeReelle ? (traites.length / dureeReelle) * 60 : 0,
      rapides: traites.filter((r) => r.ms < 5000 && r.choix !== t.items[r.item].bonne).length,
    };
  });
  const pieges = new Map<string, number>();
  for (const r of reps) {
    if (r.choix === null) continue;
    const p = tests[r.test].items[r.item].pieges[r.choix];
    if (p) pieges.set(p, (pieges.get(p) ?? 0) + 1);
  }
  const top = [...pieges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const rates = reps.filter((r) => r.choix !== tests[r.test].items[r.item].bonne);

  // Enregistrer ce résultat comme « précédent » pour la prochaine comparaison.
  useEffect(() => {
    const r: Resultat = { date: new Date().toLocaleDateString('fr-FR'), parTest: parTest.map((p) => ({ id: p.t.id, justes: p.justes, total: p.total })) };
    try {
      localStorage.setItem(CLE, JSON.stringify(r));
    } catch {
      /* stockage indisponible */
    }
    telemetrie(`Épreuve blanche enregistrée · ${rates.length} items en révision`, 'ok');
    // une seule fois, à l'arrivée sur le débriefing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="bl">
      <header className="bl-tete">
        <span className="cap accent">Débriefing · correction disponible</span>
        <h2 className="serif bl-h">Démo courte TAMI-C</h2>
        <p className="mono faint">SCORE EN % PAR TEST · PAS DE NOTE GLOBALE · {rates.length} ITEMS RATÉS ENVOYÉS EN RÉVISION (J+1)</p>
      </header>

      <section className="bl-scores" aria-label="Score par test">
        {parTest.map((p, i) => {
          const avant = precedent?.parTest.find((x) => x.id === p.t.id);
          const delta = avant ? p.justes / p.total - avant.justes / avant.total : null;
          return (
            <div key={p.t.id} className="bl-score" style={{ ['--i' as string]: i }}>
              <div className="bl-score-t">
                <span>{p.t.titre}</span>
                <span className="mono bl-score-v">
                  <Readout valeur={(p.justes / p.total) * 100} format={(v) => `${Math.round(v)} %`} />
                </span>
              </div>
              <div className="bl-score-b" role="img" aria-label={`${p.justes} justes sur ${p.total}`}>
                <span style={{ width: largeur(p.justes / p.total) }} />
              </div>
              <dl className="bl-dl mono">
                <div>
                  <dt>Brut</dt>
                  <dd>
                    {p.justes}/{p.total}
                    {p.nonTraites ? ` · ${p.nonTraites} non traité${p.nonTraites > 1 ? 's' : ''}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Temps moyen</dt>
                  <dd className={p.tempsMoyen > p.cible ? 'lent' : ''}>
                    {p.tempsMoyen.toFixed(1).replace('.', ',')} s <span className="faint">/ cible {p.cible.toFixed(1).replace('.', ',')} s</span>
                  </dd>
                </div>
                <div>
                  <dt>Débit</dt>
                  <dd>{p.debit.toFixed(1).replace('.', ',')} items/min</dd>
                </div>
                <div>
                  <dt>Dernière fois</dt>
                  <dd>{delta === null ? 'première épreuve' : `${delta >= 0 ? '+' : '−'}${Math.abs(Math.round(delta * 100))} pts (${precedent!.date})`}</dd>
                </div>
              </dl>
              {p.rapides > 0 && <p className="mono faint bl-note">{p.rapides} réponse(s) fausse(s) en moins de 5 s : lecture trop rapide ?</p>}
            </div>
          );
        })}
      </section>

      {top.length > 0 && (
        <section className="bl-pieges">
          <span className="cap">Pièges les plus fréquents</span>
          <ol>
            {top.map(([p, n]) => (
              <li key={p}>
                <span>{p}</span>
                <span className="mono">{n} fois</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="bl-rates">
        <span className="cap">Items ratés · demande pourquoi</span>
        {rates.length === 0 ? (
          <p className="muted">Aucun item raté.</p>
        ) : (
          <ul>
            {rates.map((r) => {
              const it = tests[r.test].items[r.item];
              return (
                <li key={`${r.test}-${r.item}`}>
                  <span className="mono bl-r-e">{it.enonce}</span>
                  <span className="mono bl-r-f">{r.choix === null ? 'non traité' : it.choix[r.choix]}</span>
                  <span className="mono bl-r-j">{it.choix[it.bonne]}</span>
                  <span className="bl-r-x muted">{it.explication}</span>
                  <Pourquoi
                    sujet={`Épreuve blanche : ${it.enonce}`}
                    question={
                      r.choix === null ? `Comment trouver vite la réponse à « ${it.enonce} » ?` : `Pourquoi ${it.choix[it.bonne]} et pas ${it.choix[r.choix]} ?`
                    }
                    faits={[
                      { id: 'enonce', texte: `Énoncé : ${it.enonce}`, statut: 'calcule' },
                      { id: 'reponse', texte: `Ma réponse : ${r.choix === null ? 'aucune (temps écoulé)' : it.choix[r.choix]}`, statut: 'calcule' },
                      { id: 'correction', texte: `Bonne réponse : ${it.choix[it.bonne]}. ${it.explication}`, statut: 'calcule' },
                      ...(r.choix !== null && it.pieges[r.choix] ? [{ id: 'piege', texte: `Piège : ${it.pieges[r.choix]}`, statut: 'calcule' }] : []),
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="bl-go">
        <button type="button" className="btn press" onClick={onRejouer}>
          Nouvelle épreuve blanche
        </button>
      </div>
    </div>
  );
}
