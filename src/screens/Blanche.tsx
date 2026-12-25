// Épreuve blanche (Design S-4 · 3, composition du fil Épreuves) : briefing, tests enchaînés au chrono sans correction,
// débriefing en % par test. Chaque réponse est une Tentative du carnet (contexte « blanc ») : les ratés partent en
// révision espacée et le tableau de préparation lit la blanche comme le reste.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Readout } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { RichText } from '../components/RichText';
import { EPREUVES_BLANCHES, type EpreuveBlanche, type ExamItem, type ExamTest } from '../engine/blanche';
import { useCarnet } from '../engine/carnet';
import { allSeances } from '../engine/db';
import { parseAnswer } from '../gen/maths';
import { ouvrirJarvis } from '../jarvis/contexte';
import { consumeParam, go } from '../lib/router';
import { Shell } from '../shell/Shell';
import './blanche.css';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const fr1 = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const CLE = 'eopn.blanches';

interface Rep {
  test: number;
  item: number;
  reponse: string | null; // null = non traité (temps écoulé)
  ok: boolean;
  piege: string | null;
  ms: number;
}
interface Resultat {
  date: string;
  parTest: { id: string; justes: number; total: number }[];
}
type Phase = { k: 'briefing' } | { k: 'consigne'; t: number } | { k: 'item'; t: number; i: number } | { k: 'debrief' };

const lirePrecedents = (): Record<string, Resultat> => {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? '{}');
  } catch {
    return {};
  }
};

/**
 * Marque d'épreuve en cours, dans ce navigateur : posée au départ, effacée à la fin ou à l'abandon. Si elle est encore là
 * au briefing, l'épreuve a été coupée (rechargement, appli fermée, bouton Retour). Les réponses, elles, sont au journal.
 */
const CLE_EN_COURS = 'eopn.blanche.en-cours';
interface EnCours {
  seance: string;
  titre: string;
  debut: number;
  /** Réponses données jusqu'ici. */
  n: number;
}
const lireEnCours = (): EnCours | null => {
  try {
    return JSON.parse(localStorage.getItem(CLE_EN_COURS) ?? 'null');
  } catch {
    return null;
  }
};
const ecrireEnCours = (m: EnCours | null) => {
  try {
    if (m) localStorage.setItem(CLE_EN_COURS, JSON.stringify(m));
    else localStorage.removeItem(CLE_EN_COURS);
  } catch {
    /* stockage indisponible */
  }
};

export function Blanche() {
  const { etats, startSeance, record, closeSeance } = useCarnet();
  const [choix, setChoix] = useState(() => {
    const e = consumeParam('epreuve');
    return EPREUVES_BLANCHES.some((x) => x.id === e) ? e! : EPREUVES_BLANCHES[0].id;
  });
  const epreuve = EPREUVES_BLANCHES.find((e) => e.id === choix)!;
  const [tests, setTests] = useState<ExamTest[]>([]);
  const [phase, setPhase] = useState<Phase>({ k: 'briefing' });
  const [reps, setReps] = useState<Rep[]>([]);
  const [reste, setReste] = useState(0);
  const debutItem = useRef(0);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  });
  const precedent = useMemo(() => lirePrecedents()[choix] ?? null, [choix]);

  // Mode épreuve : JARVIS et télémétrie masqués, navigation masquée (Shell en focus).
  const enEpreuve = phase.k === 'consigne' || phase.k === 'item';
  useEffect(() => {
    document.body.toggleAttribute('data-epreuve', enEpreuve);
    return () => document.body.removeAttribute('data-epreuve');
  }, [enEpreuve]);

  // Fermer ou recharger la page en pleine épreuve : le navigateur demande confirmation (iOS l'ignore, d'où la marque).
  useEffect(() => {
    if (!enEpreuve) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [enEpreuve]);

  // Sortie par le bouton Retour : l'écran disparaît sans passer par « Abandonner », on clôt la séance quand même.
  const ouverte = useRef(false);
  const clore = async () => {
    ouverte.current = false;
    ecrireEnCours(null);
    await closeSeance(); // les réponses données restent au carnet
  };
  useEffect(
    () => () => {
      if (ouverte.current) void closeSeance();
      ouverte.current = false;
    },
    [closeSeance],
  );
  const [interrompue, setInterrompue] = useState(lireEnCours);

  const commencer = () => {
    const ts = epreuve.composer(etats, Date.now() % 2 ** 30);
    setTests(ts);
    setReps([]);
    const s = startSeance('blanc');
    ouverte.current = true;
    ecrireEnCours({ seance: s.id, titre: epreuve.titre, debut: s.debut, n: 0 });
    setInterrompue(null);
    signal('lock');
    setPhase({ k: 'consigne', t: 0 });
  };

  const terminer = async () => {
    await clore();
    setPhase({ k: 'debrief' });
  };

  const abandonner = async () => {
    await clore();
    setPhase({ k: 'briefing' });
  };

  // Chrono du test : à zéro, les items restants sont « non traités » et on passe au test suivant.
  const enTest = phase.k === 'item' ? phase.t : -1;
  useEffect(() => {
    if (enTest < 0) return;
    const fin = performance.now() + reste * 1000;
    const id = setInterval(() => {
      const r = (fin - performance.now()) / 1000;
      if (r > 0) return setReste(r);
      clearInterval(id);
      setReste(0);
      const p = phaseRef.current;
      if (p.k !== 'item') return;
      setReps((rs) => [...rs, ...tests[p.t].items.slice(p.i).map((_, j) => ({ test: p.t, item: p.i + j, reponse: null, ok: false, piege: null, ms: 0 }))]);
      if (p.t + 1 < tests.length) setPhase({ k: 'consigne', t: p.t + 1 });
      else void terminer();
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

  const repondre = (reponse: string, ok: boolean, piege: string | null) => {
    const p = phaseRef.current;
    if (p.k !== 'item') return;
    const { t, i } = p;
    const it = tests[t].items[i];
    const ms = Math.round(performance.now() - debutItem.current); // mesuré avant de relancer le compteur
    record({ ...it.rec, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: false, ...(piege ? { piege } : {}) });
    const m = lireEnCours();
    if (m) ecrireEnCours({ ...m, n: m.n + 1 });
    setReps((rs) => [...rs, { test: t, item: i, reponse, ok, piege, ms }]);
    debutItem.current = performance.now();
    const suivant: Phase = i + 1 < tests[t].items.length ? { k: 'item', t, i: i + 1 } : t + 1 < tests.length ? { k: 'consigne', t: t + 1 } : { k: 'debrief' };
    phaseRef.current = suivant;
    if (suivant.k === 'debrief') void terminer();
    else setPhase(suivant);
  };

  if (phase.k === 'briefing')
    return (
      <Shell route="epreuves" hint="Conditions du jour J : un chrono par test, aucune correction avant la fin, pas de retour en arrière.">
        {interrompue && <Interrompue m={interrompue} onVu={() => (ecrireEnCours(null), setInterrompue(null))} />}
        <Briefing epreuve={epreuve} choix={choix} setChoix={setChoix} precedent={precedent} onCommencer={commencer} />
      </Shell>
    );
  if (phase.k === 'consigne')
    return (
      <Shell route="epreuves" focus>
        <Consigne test={tests[phase.t]} rang={phase.t} total={tests.length} onGo={() => demarrerTest(phase.t)} onAbandon={abandonner} />
      </Shell>
    );
  if (phase.k === 'item') {
    const test = tests[phase.t];
    return (
      <Shell route="epreuves" focus>
        <div className="bl bl-epreuve chrono" aria-label="Épreuve en cours">
          <div className="bl-barre">
            <span className="mono">
              TEST {phase.t + 1}/{tests.length} · {test.titre.toUpperCase()}
            </span>
            <span className="mono">
              {phase.i + 1}/{test.items.length}
            </span>
            <span className={`mono bl-temps${reste < 15 ? ' fin' : ''}`} aria-live="off">
              {fmt(reste)}
            </span>
          </div>
          <div className="bl-jauge" aria-hidden="true">
            <span style={{ width: `${(reste / test.dureeS) * 100}%` }} />
          </div>
          <Question key={`${phase.t}-${phase.i}`} it={test.items[phase.i]} onRepondre={repondre} />
          <div className="bl-sortie">
            <Abandon key={`${phase.t}-${phase.i}`} note="Le chrono continue. Tes réponses restent au carnet." onAbandon={abandonner} />
          </div>
        </div>
      </Shell>
    );
  }
  return (
    <Shell route="epreuves">
      <Debrief epreuve={epreuve} tests={tests} reps={reps} precedent={precedent} onRejouer={() => setPhase({ k: 'briefing' })} />
    </Shell>
  );
}

/* ---------- Abandon en deux temps ---------- */
/** « Continuer » prend la place d'« Abandonner » : un double appui n'abandonne pas. */
function Abandon({ note, onAbandon }: { note: string; onAbandon: () => void }) {
  const [confirmer, setConfirmer] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmer) boite.current?.scrollIntoView({ block: 'nearest' });
  }, [confirmer]);
  const continuer = () => {
    // Question à saisie : le clavier revient dans le champ, pas sur « Abandonner ».
    document.querySelector<HTMLInputElement>('.bl-saisie input')?.focus();
    setConfirmer(false);
  };
  if (!confirmer)
    return (
      <div className="bl-abandon">
        <button type="button" className="btn ghost small" onClick={() => setConfirmer(true)}>
          Abandonner
        </button>
      </div>
    );
  return (
    <div className="bl-abandon" ref={boite} role="group" aria-label="Abandonner l’épreuve ?">
      <button type="button" className="btn ghost small" autoFocus onClick={continuer}>
        Continuer l’épreuve
      </button>
      <p>{note}</p>
      <button type="button" className="btn ghost small bl-abandon-oui" onClick={onAbandon}>
        Confirmer l’abandon
      </button>
    </div>
  );
}

/* ---------- Une question, sans correction ---------- */
function Question({ it, onRepondre }: { it: ExamItem; onRepondre: (reponse: string, ok: boolean, piege: string | null) => void }) {
  const [saisie, setSaisie] = useState('');
  const long = it.enonce.length > 48 || Boolean(it.texte);
  const longChoix = (it.choix ?? []).some((c) => c.length > 22);

  const choisir = (k: number) => {
    if (!it.choix) return;
    onRepondre(it.choix[k], k === it.bonne, it.pieges?.[k] ?? null);
  };
  const valider = () => {
    if (!it.saisie || !saisie.trim()) return;
    const v = parseAnswer(saisie);
    onRepondre(saisie.trim(), v !== null && Math.abs(v - it.saisie.attendu) <= it.saisie.tolerance + 1e-9, null);
  };

  useEffect(() => {
    if (!it.choix) return;
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= it.choix!.length) choisir(n - 1);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  return (
    <div className={`bl-item${long ? ' bl-long' : ''}`}>
      {it.texte && (
        <div className="bl-texte">
          <RichText text={it.texte} mesures={false} />
        </div>
      )}
      {it.image && <img className="bl-img" src={it.image.src} alt={it.image.alt} />}
      <p className={`bl-enonce${long ? ' long' : ' mono'}`}>
        <RichText text={it.enonce} mesures={false} />
      </p>
      {it.choix ? (
        <div className={`bl-choix${longChoix ? ' long' : ''}`}>
          {it.choix.map((c, k) => (
            <button key={k} type="button" className="bl-c" onClick={() => choisir(k)}>
              <kbd className="mono">{k + 1}</kbd>
              <span className={longChoix ? '' : 'mono'}>{c}</span>
            </button>
          ))}
        </div>
      ) : (
        <form
          className="bl-saisie"
          onSubmit={(e) => {
            e.preventDefault();
            valider();
          }}
        >
          <input
            autoFocus
            inputMode="decimal"
            className="mono"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            aria-label="Ta réponse"
            autoComplete="off"
          />
          {it.saisie?.unite && <span className="mono muted">{it.saisie.unite}</span>}
          <button type="submit" className="btn small" disabled={!saisie.trim()}>
            Valider
          </button>
        </form>
      )}
      <p className="mono faint bl-regle">Pas de correction avant la fin · pas de retour en arrière{it.choix ? ` · touches 1 à ${it.choix.length}` : ' · Entrée pour valider'}</p>
    </div>
  );
}

/* ---------- Épreuve précédente coupée ---------- */
function Interrompue({ m, onVu }: { m: EnCours; onVu: () => void }) {
  // On compte ce que le carnet a vraiment gardé, on ne le suppose pas.
  const [gardees, setGardees] = useState<number | null>(null);
  useEffect(() => {
    void allSeances().then((l) => setGardees(l.find((s) => s.id === m.seance)?.tentatives.length ?? 0));
  }, [m.seance]);
  if (gardees === null) return null;
  const quand = new Date(m.debut).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const s = m.n > 1 ? 's' : '';
  return (
    <div className="bl-coupee" role="status">
      <p>
        L’épreuve « {m.titre} » du {quand} a été interrompue
        {m.n === 0
          ? ' avant la première réponse.'
          : gardees >= m.n
            ? ` après ${m.n} réponse${s}, gardée${s} au carnet.`
            : ` après ${m.n} réponse${s}, dont ${gardees} seulement au carnet.`}{' '}
        Elle ne peut pas être reprise en cours : il faut la recommencer du début.
      </p>
      <button type="button" className="btn ghost small" onClick={onVu}>
        J’ai compris
      </button>
    </div>
  );
}

/* ---------- Briefing ---------- */
function Briefing({
  epreuve,
  choix,
  setChoix,
  precedent,
  onCommencer,
}: {
  epreuve: EpreuveBlanche;
  choix: string;
  setChoix: (id: string) => void;
  precedent: Resultat | null;
  onCommencer: () => void;
}) {
  const duree = epreuve.tests.reduce((s, t) => s + t.dureeS, 0);
  return (
    <div className="bl">
      <header className="bl-tete">
        <span className="cap accent">Épreuve blanche · conditions du jour J</span>
        <h2 className="serif bl-h">Tout enchaîner, corriger à la fin.</h2>
        <p className="muted bl-p">
          Un chrono par test, aucune correction pendant l’épreuve, pas de retour en arrière. JARVIS se tait jusqu’au débriefing. Ton échelon est figé : pas
          d’adaptation en cours. Les questions ratées partent en révision pour demain.
        </p>
      </header>

      <div className="bl-cartes" role="radiogroup" aria-label="Épreuve blanche">
        {EPREUVES_BLANCHES.map((x) => (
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
            <span className="mono bl-carte-d">{Math.round(x.tests.reduce((s, t) => s + t.dureeS, 0) / 60)} min</span>
          </button>
        ))}
      </div>

      <section className="bl-compo">
        <div className="bl-compo-t">
          <span className="cap">Composition</span>
          <span className="prep-statut s-secondaire mono">PROPOSITION · RIEN N’EST PUBLIÉ</span>
        </div>
        <ol className="bl-parties">
          {epreuve.tests.map((t, i) => (
            <li key={t.id}>
              <span className="mono faint">{i + 1}</span>
              <span>{t.titre}</span>
              <span className="mono">{t.n} questions</span>
              <span className="mono faint">{fmt(t.dureeS)}</span>
            </li>
          ))}
        </ol>
        <p className="mono faint bl-note">
          Officiel (vérifié le 10/12/2026) : {epreuve.officiel} {epreuve.proposition} Score en %, jamais une note sur 20.
        </p>
        {epreuve.horsBlanche.length > 0 && (
          <div className="bl-hors">
            <span className="cap faint">À passer dans leur exercice, pas dans cette blanche</span>
            <ul>
              {epreuve.horsBlanche.map((h) => (
                <li key={h.titre}>
                  <button type="button" className="jv-lien" onClick={() => go(h.route, { train: h.train })}>
                    {h.titre}
                  </button>
                  <span className="muted"> : {h.pourquoi}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="bl-go">
        <button type="button" className="btn press" onClick={onCommencer}>
          Commencer · {fmt(duree)}
        </button>
        <span className="mono faint">
          {precedent ? `DERNIÈRE FOIS LE ${precedent.date} · ` : ''}
          SANS RETOUR EN ARRIÈRE
        </span>
      </div>
    </div>
  );
}

/* ---------- Consigne entre deux tests (30 s, sautable) ---------- */
function Consigne({ test, rang, total, onGo, onAbandon }: { test: ExamTest; rang: number; total: number; onGo: () => void; onAbandon: () => void }) {
  const [s, setS] = useState(30);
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
          {test.items.length} questions · {fmt(test.dureeS)} · le chrono part quand tu commences
        </p>
        <div className="bl-go">
          <button type="button" className="btn" onClick={onGo}>
            Commencer le test
          </button>
          <Abandon note="Sans choix de ta part, le test part à la fin des 30 s. Tes réponses restent au carnet." onAbandon={onAbandon} />
        </div>
      </div>
    </div>
  );
}

/* ---------- Débriefing ---------- */
function Debrief({ epreuve, tests, reps, precedent, onRejouer }: { epreuve: EpreuveBlanche; tests: ExamTest[]; reps: Rep[]; precedent: Resultat | null; onRejouer: () => void }) {
  const parTest = tests.map((t, ti) => {
    const rs = reps.filter((r) => r.test === ti);
    const traites = rs.filter((r) => r.reponse !== null);
    const justes = rs.filter((r) => r.ok).length;
    const duree = traites.reduce((s, r) => s + r.ms, 0) / 1000;
    return {
      t,
      justes,
      total: t.items.length,
      nonTraites: t.items.length - traites.length,
      tempsMoyen: traites.length ? duree / traites.length : 0,
      cible: t.dureeS / t.items.length,
      debit: duree ? (traites.length / duree) * 60 : 0,
      rapides: traites.filter((r) => r.ms < 5000 && !r.ok).length,
    };
  });
  const pieges = new Map<string, number>();
  for (const r of reps) if (r.piege) pieges.set(r.piege, (pieges.get(r.piege) ?? 0) + 1);
  const top = [...pieges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const rates = reps.filter((r) => !r.ok);

  useEffect(() => {
    const r: Resultat = { date: new Date().toLocaleDateString('fr-FR'), parTest: parTest.map((p) => ({ id: p.t.id, justes: p.justes, total: p.total })) };
    try {
      localStorage.setItem(CLE, JSON.stringify({ ...lirePrecedents(), [epreuve.id]: r }));
    } catch {
      /* stockage indisponible */
    }
    // une seule fois, à l'arrivée sur le débriefing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pourquoi = (it: ExamItem, r: Rep) =>
    ouvrirJarvis({
      question:
        r.reponse === null
          ? `Comment trouver vite la réponse à cette question d’épreuve blanche ?`
          : `Pourquoi ma réponse « ${r.reponse} » est fausse alors que la bonne est « ${it.attendu} » ? Explique la méthode pour ne plus me tromper.`,
      contexte: {
        sujet: `une question ratée de l’épreuve blanche ${epreuve.titre}`,
        faits: [`Énoncé : ${it.enonce}`, it.texte ? `Texte : ${it.texte.slice(0, 900)}` : '', `Ma réponse : ${r.reponse ?? 'aucune (temps écoulé)'}`, `Bonne réponse : ${it.attendu}`, `Explication : ${it.explication}`, r.piege ? `Piège : ${r.piege}` : '']
          .filter(Boolean)
          .join('\n'),
      },
      envoyer: true,
    });

  return (
    <div className="bl">
      <header className="bl-tete">
        <span className="cap accent">Débriefing · correction disponible</span>
        <h2 className="serif bl-h">{epreuve.titre}</h2>
        <p className="mono faint">
          SCORE EN % PAR TEST · PAS DE NOTE GLOBALE · {rates.length} QUESTION{rates.length > 1 ? 'S' : ''} RATÉE{rates.length > 1 ? 'S' : ''}
          {rates.some((r) => r.reponse !== null) ? ' · EN RÉVISION DEMAIN' : ''}
        </p>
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
                <span style={{ width: `${Math.round((p.justes / p.total) * 100)}%` }} />
              </div>
              <dl className="bl-dl mono">
                <div>
                  <dt>Brut</dt>
                  <dd>
                    {p.justes}/{p.total}
                    {p.nonTraites ? ` · ${p.nonTraites} non traitée${p.nonTraites > 1 ? 's' : ''}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Temps moyen</dt>
                  <dd className={p.tempsMoyen > p.cible ? 'lent' : ''}>
                    {fr1(p.tempsMoyen)} s <span className="faint">/ cible {fr1(p.cible)} s</span>
                  </dd>
                </div>
                <div>
                  <dt>Débit</dt>
                  <dd>{fr1(p.debit)} par min</dd>
                </div>
                <div>
                  <dt>Dernière fois</dt>
                  <dd>{delta === null ? 'première blanche' : `${delta >= 0 ? '+' : '−'}${Math.abs(Math.round(delta * 100))} pts (${precedent!.date})`}</dd>
                </div>
              </dl>
              {p.rapides > 0 && (
                <p className="mono faint bl-note">
                  {p.rapides} réponse{p.rapides > 1 ? 's' : ''} fausse{p.rapides > 1 ? 's' : ''} en moins de 5 s : lecture trop rapide ?
                </p>
              )}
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
        <span className="cap">Questions ratées · demande pourquoi</span>
        {rates.length === 0 ? (
          <p className="muted">Aucune question ratée.</p>
        ) : (
          <ul>
            {rates.slice(0, 60).map((r) => {
              const it = tests[r.test].items[r.item];
              return (
                <li key={`${r.test}-${r.item}`}>
                  <span className="bl-r-e">
                    <RichText text={it.enonce} mesures={false} />
                  </span>
                  <span className="mono bl-r-f">{r.reponse ?? 'non traitée'}</span>
                  <span className="mono bl-r-j">{it.attendu}</span>
                  <span className="bl-r-x muted">
                    <RichText text={it.explication} />
                  </span>
                  <button type="button" className="btn ghost small jv-pourquoi" onClick={() => pourquoi(it, r)}>
                    Pourquoi ? · JARVIS
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {rates.length > 60 && <p className="mono faint">{rates.length - 60} autres questions ratées : elles reviendront en révision.</p>}
      </section>

      <div className="bl-go">
        <button type="button" className="btn press" onClick={onRejouer}>
          Nouvelle épreuve blanche
        </button>
        <button type="button" className="btn ghost" onClick={() => go('carnet')}>
          Voir mon tableau de préparation
        </button>
      </div>
    </div>
  );
}
