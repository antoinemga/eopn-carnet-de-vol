// « Diagnostic de panne » : le tableau joue un vol, une panne s'installe, il se fige ; quelle panne ?
// Correction : le vol rejoué avec, pour chaque cadran faux, la courbe vraie et la courbe affichée.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfidencePicker, Verdict } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { useReducedMotion } from '../../design/stark/motion';
import { SourceLine } from '../components/ItemView';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import type { Confiance } from '../engine/types';
import { ACCELERE, CAUSES, IPS, makePanne, NOMS_PANNES, PANNES, PANNES_SKILL, piegePanne, type Image, type PanneId, type PanneItem } from '../gen/pannes';
import { Panel } from '../instruments/Panel';
import { ouvrirJarvis } from '../jarvis/contexte';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './pannes.css';

const SOURCE = 'ep-faa-phak-ch8';
const SCENARIO: Record<string, string> = { palier: 'palier', acceleration: 'accélération en palier', montee: 'montée', descente: 'descente' };

export function PannesRun({ budget = 8, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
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
    () => new Picker<string>(etats.banque, [PANNES_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('inst-pannes:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const tirer = () => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    return { it: makePanne(force || p.echelon, p.seed), review: p.review };
  };
  const [cur, setCur] = useState(tirer);
  const [n, setN] = useState(0);
  return (
    <Shell route={route} focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => void fin()}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">DIAGNOSTIC DE PANNE · ÉCHELON {cur.it.echelon}</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        <Diagnostic
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          last={n + 1 >= budget}
          onAnswer={(choisie, ms, conf) => {
            const ok = choisie === cur.it.panne;
            record({
              module: 'banque',
              skill: PANNES_SKILL,
              itemKey: cur.it.key,
              eopn: PANNES.eopn,
              format: 'qcm',
              echelon: cur.it.echelon,
              seed: cur.it.seed,
              reponse: choisie,
              resultat: ok ? 'juste' : 'faux',
              tempsMs: ms,
              revision: cur.review,
              confiance: conf,
              ...(ok ? {} : { piege: piegePanne(cur.it.panne, choisie) }),
            });
            picker.update(PANNES_SKILL, ok, cur.review);
          }}
          onNext={() => {
            if (n + 1 >= budget) void fin();
            else (setN(n + 1), setCur(tirer()));
          }}
        />
      </div>
    </Shell>
  );
}

/** Joue les images à 30 par seconde ; renvoie l'index courant. */
function useLecture(nb: number, jouer: number) {
  const reduit = useReducedMotion();
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!jouer) return;
    if (reduit) {
      setK(nb - 1);
      return;
    }
    setK(0);
    const t0 = performance.now();
    let raf = 0;
    const pas = () => {
      const i = Math.min(nb - 1, Math.floor(((performance.now() - t0) / 1000) * IPS));
      setK(i);
      if (i < nb - 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [nb, jouer, reduit]);
  return k;
}

function Diagnostic({ it, review, last, onAnswer, onNext }: { it: PanneItem; review: boolean; last: boolean; onAnswer: (p: PanneId, ms: number, conf: Confiance) => void; onNext: () => void }) {
  const [jouer, setJouer] = useState(1);
  const k = useLecture(it.images.length, jouer);
  const fige = k >= it.images.length - 1;
  const [conf, setConf] = useState<Confiance | null>(null);
  const [rep, setRep] = useState<PanneId | null>(null);
  const t0 = useRef<number | null>(null);
  useEffect(() => {
    if (fige && t0.current === null) t0.current = performance.now();
  }, [fige]);
  const im = it.images[k];
  const ok = rep === it.panne;
  const repondre = (p: PanneId) => {
    if (!conf || rep) return;
    setRep(p);
    signal(p === it.panne ? 'juste' : 'faux');
    onAnswer(p, Math.round(performance.now() - (t0.current ?? performance.now())), conf);
    setJouer((j) => j + 1); // la correction rejoue le vol avec les courbes
  };
  const tAff = k / IPS;
  const pourquoi = () =>
    ouvrirJarvis({
      question: `J’ai répondu « ${NOMS_PANNES[rep!]} » au lieu de « ${NOMS_PANNES[it.panne]} ». Explique-moi comment distinguer ces deux pannes sur les cadrans.`,
      contexte: {
        sujet: 'l’exercice Diagnostic de panne (circuit Pitot-statique et dépression)',
        faits: [
          `Scénario : ${SCENARIO[it.scenario]}, vol accéléré ×${ACCELERE}.`,
          `Panne réelle : ${NOMS_PANNES[it.panne]}. ${CAUSES[it.panne]}`,
          `Réponse de l’élève : ${NOMS_PANNES[rep!]}. ${CAUSES[rep!]}`,
          `Cadrans faux pendant le vol : ${it.faux.length ? it.faux.join(', ') : 'aucun'}.`,
          `Source : [${SOURCE}] FAA, Pilot’s Handbook of Aeronautical Knowledge, chapitre 8 (secondaire).`,
        ].join('\n'),
      },
      envoyer: true,
    });

  return (
    <div className="pn">
      <div className="pn-tete">
        <span className="mono pn-kick">
          {SCENARIO[it.scenario].toUpperCase()} · VOL ACCÉLÉRÉ ×{ACCELERE}
          {review ? ' · REVANCHE' : ''}
        </span>
        <span className="mono pn-temps">
          {fige && !rep ? 'TABLEAU FIGÉ' : `${(tAff * ACCELERE).toFixed(0)} S DE VOL`}
          {it.injection > 0 && tAff >= it.injection && rep ? ' · PANNE EN COURS' : ''}
        </span>
      </div>
      <div className={`pn-tableau${fige && !rep ? ' fige' : ''}`}>
        <Panel st={im.vrai} affiche={im.affiche} animate={false} marques={rep ? it.faux : undefined} />
        <span className="pn-barre" aria-hidden="true">
          <span style={{ width: `${(k / (it.images.length - 1)) * 100}%` }} />
          {it.injection > 0 && <i style={{ left: `${(it.injection / it.duree) * 100}%` }} />}
        </span>
      </div>

      {!fige && !rep && <p className="mono faint pn-consigne">OBSERVE LES SIX CADRANS : UNE PANNE PEUT S’INSTALLER. LE TABLEAU VA SE FIGER.</p>}

      {fige && !rep && (
        <section className="pn-q">
          <h2 className="serif pn-h">Quelle panne ?</h2>
          <ConfidencePicker value={conf} onChange={setConf} />
          <div className="pn-choix" role="group" aria-label="Pannes possibles">
            {it.choix.map((p) => (
              <button key={p} type="button" className="pn-b press" disabled={!conf} onClick={() => repondre(p)}>
                {NOMS_PANNES[p]}
              </button>
            ))}
          </div>
          <button type="button" className="btn ghost small" onClick={() => setJouer((j) => j + 1)}>
            Revoir le vol
          </button>
        </section>
      )}

      {rep && (
        <>
          {it.faux.length > 0 && <Courbes it={it} k={k} />}
          <Verdict
            issue={ok ? 'juste' : 'faux'}
            attendu={NOMS_PANNES[it.panne]}
            ecart={ok ? undefined : `Tu as choisi : ${NOMS_PANNES[rep]}`}
            pourquoi={CAUSES[it.panne]}
            source={<SourceLine ids={[SOURCE]} statut="secondaire" />}
            actions={
              <>
                <button type="button" className="btn ghost" onClick={() => setJouer((j) => j + 1)}>
                  Rejouer
                </button>
                {!ok && (
                  <button type="button" className="btn ghost" onClick={pourquoi}>
                    Pourquoi ? · JARVIS
                  </button>
                )}
                <button type="button" className="btn" onClick={onNext}>
                  {last ? 'Terminer' : 'Vol suivant'}
                </button>
              </>
            }
          />
        </>
      )}
    </div>
  );
}

const COURBE: Record<PanneItem['faux'][number], { nom: string; v: (im: Image, aff: boolean) => number; unite: string }> = {
  asi: { nom: 'Anémomètre', v: (im, a) => (a ? im.affiche.asi.spd : im.vrai.spd), unite: 'kt' },
  alt: { nom: 'Altimètre', v: (im, a) => (a ? im.affiche.alt.alt : im.vrai.alt), unite: 'ft' },
  vsi: { nom: 'Variomètre', v: (im, a) => (a ? im.affiche.vsi.vs : im.vrai.vs), unite: 'ft/min' },
  ai: { nom: 'Horizon (inclinaison)', v: (im, a) => (a ? im.affiche.ai.bank : im.vrai.bank), unite: '°' },
  hdg: { nom: 'Conservateur de cap', v: (im, a) => (a ? im.affiche.hdg.hdg : im.vrai.hdg), unite: '°' },
};

/** Pour chaque cadran faux : valeur vraie (trait plein) et valeur affichée (pointillés), curseur synchronisé avec le rejeu. */
function Courbes({ it, k }: { it: PanneItem; k: number }) {
  const W = 300;
  const H = 70;
  return (
    <section className="pn-courbes" aria-label="Valeur vraie et valeur affichée">
      <span className="mono faint pn-leg">
        <i className="pn-l-vrai" /> VALEUR VRAIE <i className="pn-l-aff" /> AFFICHÉE
      </span>
      {it.faux.map((g) => {
        const c = COURBE[g];
        const vrai = it.images.map((im) => c.v(im, false));
        const aff = it.images.map((im) => c.v(im, true));
        let lo = Math.min(...vrai, ...aff);
        let hi = Math.max(...vrai, ...aff);
        if (hi - lo < 1) (lo -= 1), (hi += 1);
        const y = (v: number) => H - 6 - ((v - lo) / (hi - lo)) * (H - 12);
        const x = (i: number) => (i / (it.images.length - 1)) * W;
        const ligne = (arr: number[]) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
        const fmt = (v: number) => Math.round(v).toLocaleString('fr-FR');
        return (
          <figure key={g} className="pn-courbe">
            <figcaption>
              <span>{c.nom}</span>
              <span className="mono faint">
                vrai {fmt(vrai[k])} · affiché <b>{fmt(aff[k])}</b> {c.unite}
              </span>
            </figcaption>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
              {it.injection > 0 && <line x1={(it.injection / it.duree) * W} x2={(it.injection / it.duree) * W} y1={0} y2={H} className="pn-inj" />}
              <path d={ligne(vrai)} className="pn-vrai" />
              <path d={ligne(aff)} className="pn-aff" />
              <line x1={x(k)} x2={x(k)} y1={0} y2={H} className="pn-cur" />
            </svg>
          </figure>
        );
      })}
    </section>
  );
}
