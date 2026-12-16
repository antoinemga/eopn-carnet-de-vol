// « Vrai ou périmé ? » : une fiche de révision datée, une affirmation ; encore à jour, ou périmée depuis ?
// Correction : la frise défile de la date de la fiche à aujourd'hui et l'affirmation se réécrit au passage du changement.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfidencePicker, DecodeTexte, Verdict } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { useReducedMotion } from '../../design/stark/motion';
import { SourceLine } from '../components/ItemView';
import { REGISTRE } from '../content/registry';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import type { Confiance } from '../engine/types';
import { ESC_EOPN } from '../gen/escadrons';
import { dateLisible, frise, makePerime, moisLisible, PERIME_SKILL, piegePerime, VERIFIE_AU, type PerimeItem } from '../gen/perime';
import { ouvrirJarvis } from '../jarvis/contexte';
import { localDay } from '../lib/day';
import { go } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './perime.css';

const BUDGET = 8;
const LIB: Record<Reponse, string> = { 'a-jour': 'encore à jour', perime: 'périmée', jamais: 'jamais vraie' };

export function PerimeRun({ onExit }: { onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const parti = useRef(false);
  useEffect(() => {
    if (!parti.current) {
      parti.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fin = async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [PERIME_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('esc-perime:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const tirer = () => {
    const p = picker.next();
    return { it: makePerime(p.echelon, p.seed), review: p.review };
  };
  const [cur, setCur] = useState(tirer);
  const [n, setN] = useState(0);
  const [justes, setJustes] = useState(0);
  return (
    <Shell route="escadrons" focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => void fin()}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">VRAI OU PÉRIMÉ ? · {justes} JUSTE{justes > 1 ? 'S' : ''}</span>
          <span className="mono route-count">
            {Math.min(n + 1, BUDGET)}/{BUDGET}
          </span>
        </div>
        <Carte
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          onAnswer={(ok, reponse, ms, conf, ecart) => {
            if (ok) setJustes((j) => j + 1);
            record({
              module: 'banque',
              skill: PERIME_SKILL,
              itemKey: cur.it.key,
              eopn: ESC_EOPN,
              format: 'vrai-faux',
              echelon: cur.it.echelon,
              seed: cur.it.seed,
              reponse,
              resultat: ok ? 'juste' : 'faux',
              tempsMs: ms,
              revision: cur.review,
              confiance: conf,
              ...(ok ? {} : { piege: piegePerime(cur.it, reponse) }),
              ...(ecart !== undefined ? { ecart } : {}),
            });
            picker.update(PERIME_SKILL, ok, cur.review);
          }}
          last={n + 1 >= BUDGET}
          onNext={() => {
            if (n + 1 >= BUDGET) void fin();
            else (setN(n + 1), setCur(tirer()));
          }}
        />
      </div>
    </Shell>
  );
}

type Reponse = 'a-jour' | 'perime' | 'jamais';

function Carte({
  it,
  review,
  onAnswer,
  onNext,
  last,
}: {
  it: PerimeItem;
  review: boolean;
  onAnswer: (ok: boolean, reponse: string, ms: number, conf: Confiance, ecart?: number) => void;
  onNext: () => void;
  last: boolean;
}) {
  const [conf, setConf] = useState<Confiance | null>(null);
  const [rep, setRep] = useState<Reponse | null>(null);
  const [annee, setAnnee] = useState<number | null>(null);
  const [moisChoisi, setMoisChoisi] = useState<number | null>(null);
  const t0 = useRef(performance.now());
  const ok = rep === it.attendu;
  const anneeChg = Number(it.c.date.slice(0, 4));
  const moisChg = Number(it.c.date.slice(5, 7));
  // Bonus « dater » : seulement après un « Périmé » juste, compté dans la même tentative (écart en mois).
  const bonus = rep !== null && ok && it.dater !== null;
  const bonusFini = !bonus || (annee !== null && (it.dater === 'annee' || moisChoisi !== null || annee !== anneeChg));
  const repondre = (r: Reponse) => {
    if (!conf || rep) return;
    setRep(r);
    const juste = r === it.attendu;
    signal(juste ? 'juste' : 'faux');
    if (!juste || it.dater === null) onAnswer(juste, r, Math.round(performance.now() - t0.current), conf);
  };
  // La tentative d'un « Périmé » juste avec bonus est enregistrée une fois la date posée.
  const enregistre = useRef(false);
  useEffect(() => {
    if (!bonus || !bonusFini || enregistre.current || !conf) return;
    enregistre.current = true;
    const ecart = annee === anneeChg ? (it.dater === 'mois' && moisChoisi !== null ? Math.abs(moisChoisi - moisChg) : 0) : Math.abs((annee ?? anneeChg) - anneeChg) * 12;
    onAnswer(true, `perime · daté ${annee}${moisChoisi ? `-${String(moisChoisi).padStart(2, '0')}` : ''}`, Math.round(performance.now() - t0.current), conf, ecart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bonus, bonusFini]);

  const pourquoi = () =>
    ouvrirJarvis({
      question: `Pourquoi l’affirmation « ${it.affirmation} » est-elle ${LIB[it.attendu]} ? Cite la décision ou l’article.`,
      contexte: {
        sujet: `l’exercice Vrai ou périmé ? (escadres et escadrons)`,
        faits: [
          `Fiche de révision de ${moisLisible(it.fiche)} : « ${it.affirmation} ».`,
          `Réponse de l’élève : ${rep ? LIB[rep] : '?'} ; attendu : ${LIB[it.attendu]}.`,
          `Avant le ${dateLisible(it.c.date)} : ${it.c.avant}`,
          `Depuis le ${dateLisible(it.c.date)} : ${it.c.apres}`,
          `Sources : ${it.c.sources.map((s) => { const x = REGISTRE.sources.get(s); return x ? `[${s}] ${x.editeur}, « ${x.titre} »${x.publie ? `, ${x.publie}` : ''}` : s; }).join(' ; ')}.`,
        ].join('\n'),
      },
      envoyer: true,
    });

  const annees: number[] = [];
  for (let a = Number(it.fiche.slice(0, 4)); a <= Number(VERIFIE_AU.slice(0, 4)); a++) annees.push(a);

  return (
    <div className="pe">
      <article className={`pe-fiche${rep ? ' tournee' : ''}`}>
        <span className="mono pe-kick">
          FICHE DE RÉVISION · {moisLisible(it.fiche).toUpperCase()} · ÉCHELON {it.echelon}
          {review ? ' · REVANCHE' : ''}
        </span>
        <p className="serif pe-aff">« {it.affirmation} »</p>
        {!rep && <p className="pe-q">Au {dateLisible(VERIFIE_AU)}, cette affirmation est-elle encore à jour ?</p>}
      </article>

      {!rep ? (
        <div className="pe-rep">
          <ConfidencePicker value={conf} onChange={setConf} />
          <div className="pe-choix" role="group" aria-label="Ta réponse">
            <button type="button" className="pe-b press" disabled={!conf} onClick={() => repondre('a-jour')}>
              <span className="serif">Encore à jour</span>
              <span className="mono faint">RIEN N’A CHANGÉ DEPUIS LA FICHE</span>
            </button>
            <button type="button" className="pe-b press" disabled={!conf} onClick={() => repondre('perime')}>
              <span className="serif">Périmée</span>
              <span className="mono faint">UN CHANGEMENT OFFICIEL EST PASSÉ</span>
            </button>
            <button type="button" className="pe-b press" disabled={!conf} onClick={() => repondre('jamais')}>
              <span className="serif">Jamais vraie</span>
              <span className="mono faint">NI AVANT NI APRÈS</span>
            </button>
          </div>
          {!conf && <p className="mono faint ob-hint">DÉCLARE TA CONFIANCE POUR RÉPONDRE</p>}
        </div>
      ) : (
        <>
          <Frise it={it} />
          {bonus && !bonusFini && (
            <section className="pe-dater">
              <span className="cap accent">Bonus · {annee === null ? 'en quelle année ?' : 'quel mois ?'}</span>
              <div className="pe-dater-b">
                {annee === null
                  ? annees.map((a) => (
                      <button key={a} type="button" className="va-fam press" onClick={() => (setAnnee(a), signal(a === anneeChg ? 'tick' : 'faux'))}>
                        {a}
                      </button>
                    ))
                  : Array.from({ length: 12 }, (_, k) => k + 1).map((m) => (
                      <button key={m} type="button" className="va-fam press" onClick={() => (setMoisChoisi(m), signal(m === moisChg ? 'juste' : 'tick'))}>
                        {moisLisible(`2000-${String(m).padStart(2, '0')}`).split(' ')[0]}
                      </button>
                    ))}
              </div>
            </section>
          )}
          {bonusFini && (
            <Verdict
              issue={ok ? 'juste' : 'faux'}
              attendu={
                it.attendu === 'perime'
                  ? `Périmée depuis le ${dateLisible(it.c.date)}`
                  : it.attendu === 'a-jour'
                    ? `À jour : changement du ${dateLisible(it.c.date)}`
                    : 'Jamais vraie'
              }
              ecart={
                bonus
                  ? annee === anneeChg && (it.dater === 'annee' || moisChoisi === moisChg)
                    ? 'Bien daté'
                    : `Tu as daté ${moisChoisi ? moisLisible(`${annee}-${String(moisChoisi).padStart(2, '0')}`) : annee}`
                  : ok
                    ? undefined
                    : it.attendu === 'jamais'
                      ? 'Affirmation fausse prise pour un fait'
                      : rep === 'jamais'
                        ? 'C’était un vrai fait, daté'
                        : it.attendu === 'perime'
                          ? 'Information périmée prise pour vraie'
                          : 'Fait à jour cru périmé'
              }
              pourquoi={`Avant : ${it.c.avant} Depuis : ${it.c.apres}`}
              source={<SourceLine ids={it.c.sources} statut={it.c.statut} date={it.c.date} />}
              actions={
                <>
                  {!ok && (
                    <button type="button" className="btn ghost" onClick={pourquoi}>
                      Pourquoi ? · JARVIS
                    </button>
                  )}
                  <button type="button" className="btn" onClick={onNext}>
                    {last ? 'Terminer' : 'Fiche suivante'}
                  </button>
                </>
              }
            />
          )}
        </>
      )}
    </div>
  );
}

/** La frise de correction : un curseur part de la date de la fiche et va jusqu'à aujourd'hui ; au passage du changement, le texte se réécrit. */
function Frise({ it }: { it: PerimeItem }) {
  const f = useMemo(() => frise(it), [it]);
  const reduit = useReducedMotion();
  const depart = f.pos(it.fiche);
  const chg = f.pos(it.c.date);
  const [p, setP] = useState(reduit ? 1 : depart);
  useEffect(() => {
    if (reduit) return;
    const t0 = performance.now();
    const duree = 1400;
    let raf = 0;
    const pas = () => {
      const k = Math.min(1, (performance.now() - t0) / duree);
      setP(depart + (1 - depart) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [depart, reduit]);
  const apres = p >= chg;
  const annees: { a: number; x: number }[] = [];
  for (let a = 2021; a <= 2027; a++) {
    const x = f.pos(`${a}-01-01`);
    if (x > 0 && x < 1) annees.push({ a, x });
  }
  return (
    <section className="pe-frise" aria-label="Frise du changement">
      <div className="pe-ligne">
        <span className="pe-parcours" style={{ left: `${depart * 100}%`, width: `${Math.max(0, p - depart) * 100}%` }} />
        {annees.map(({ a, x }) => (
          <span key={a} className="pe-an mono" style={{ left: `${x * 100}%` }}>
            {a}
          </span>
        ))}
        <span className="pe-m pe-m-fiche" style={{ left: `${depart * 100}%` }} title="Date de la fiche">
          <span className="mono">FICHE</span>
        </span>
        <span className={`pe-m pe-m-chg${apres ? ' on' : ''}`} style={{ left: `${chg * 100}%` }} title="Changement officiel">
          <span className="mono">{dateLisible(it.c.date).toUpperCase()}</span>
        </span>
        <span className="pe-m pe-m-auj" style={{ left: '100%' }}>
          <span className="mono">AUJOURD’HUI</span>
        </span>
        <span className="pe-curseur" style={{ left: `${p * 100}%` }} />
      </div>
      <p className={`pe-etat${apres ? ' apres' : ''}`}>
        <span className="mono faint">{apres ? 'DEPUIS LE CHANGEMENT' : 'AVANT LE CHANGEMENT'}</span>
        <DecodeTexte key={apres ? 'b' : 'a'} texte={apres ? it.c.apres : it.c.avant} duree={420} />
      </p>
    </section>
  );
}
