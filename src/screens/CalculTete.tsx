// « Calcul de tête du pilote » : un énoncé de vol, la saisie au pavé, un chrono cible.
// La correction trace le schéma, donne les étapes de la règle de tête puis la valeur exacte ;
// les deux sont acceptées (tolérance calculée par le générateur).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ConfidencePicker, Verdict } from '../../design/stark/components';
import { SourceTag } from '../../design/stark/components/SourceTag';
import { signal } from '../../design/stark/feedback';
import { NumberEntry } from '../components/NumberEntry';
import { REGISTRE } from '../content/registry';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import type { Confiance } from '../engine/types';
import { fr, juger, lireNombre, makeTete, NOMS_FAMILLES, piegeTete, TETE, TETE_SKILL, type Issue, type Schema, type TeteItem } from '../gen/calcultete';
import { ouvrirJarvis } from '../jarvis/contexte';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './calcultete.css';

export function CalculTeteRun({ budget = 8, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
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
    () => new Picker<string>(etats.banque, [TETE_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('tete:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Pas deux fois le même énoncé dans une série (les valeurs rondes des premiers échelons se répètent vite).
  const vus = useRef(new Set<string>());
  const tirer = () => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    const e = force || p.echelon;
    let it = makeTete(e, p.seed);
    for (let k = 1; !p.review && vus.current.has(it.enonce) && k <= 8; k++) it = makeTete(e, (p.seed + k * 7919) >>> 0);
    vus.current.add(it.enonce);
    return { it, review: p.review };
  };
  const [cur, setCur] = useState(tirer);
  const [n, setN] = useState(0);
  const [justes, setJustes] = useState(0);
  return (
    <Shell route={route} focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => void fin()}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">
            CALCUL DE TÊTE · {justes} JUSTE{justes > 1 ? 'S' : ''}
          </span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        <Enonce
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          last={n + 1 >= budget}
          onAnswer={(ok, reponse, ms, conf, ecart, piege) => {
            if (ok) setJustes((j) => j + 1);
            record({
              module: 'banque',
              skill: TETE_SKILL,
              itemKey: cur.it.key,
              eopn: TETE.eopn,
              format: 'saisie',
              echelon: cur.it.echelon,
              seed: cur.it.seed,
              reponse,
              resultat: ok ? 'juste' : 'faux',
              tempsMs: ms,
              revision: cur.review,
              confiance: conf,
              ecart,
              ...(piege ? { piege } : {}),
            });
            picker.update(TETE_SKILL, ok, cur.review);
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

const arrondi = (x: number) => Math.round(x * 100) / 100;

function Enonce({
  it,
  review,
  last,
  onAnswer,
  onNext,
}: {
  it: TeteItem;
  review: boolean;
  last: boolean;
  onAnswer: (ok: boolean, reponse: string, ms: number, conf: Confiance, ecart: number, piege?: string) => void;
  onNext: () => void;
}) {
  const [conf, setConf] = useState<Confiance | null>(null);
  const [saisie, setSaisie] = useState('');
  const [valeur, setValeur] = useState<number | null>(null);
  const [sens, setSens] = useState<0 | 1 | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const t0 = useRef(performance.now());
  const issueNum: Issue | null = valeur === null ? null : juger(it, valeur);
  const attendSens = valeur !== null && !!it.sens && sens === null;
  const fini = valeur !== null && !attendSens;
  const sensFaux = !!it.sens && sens !== null && sens !== it.sens.bon;
  const issue: Issue | null = !fini ? null : sensFaux ? 'faux' : issueNum;

  // Enregistrement une fois la réponse complète (valeur, puis sens pour le calage).
  const enregistre = useRef(false);
  useEffect(() => {
    if (!fini || enregistre.current || !conf || valeur === null) return;
    enregistre.current = true;
    const ok = issue === 'juste';
    signal(ok ? 'juste' : 'faux');
    const rep = `${saisie}${it.sens && sens !== null ? ` · ${it.sens.choix[sens]}` : ''}`;
    onAnswer(ok, rep, ms ?? Math.round(performance.now() - t0.current), conf, arrondi(Math.abs(valeur - it.exact)), ok ? undefined : piegeTete(it, valeur, sensFaux));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fini]);

  const valider = () => {
    if (!conf || valeur !== null) return;
    const v = lireNombre(saisie);
    if (v === null) return;
    setMs(Math.round(performance.now() - t0.current));
    setValeur(v);
  };

  useEffect(() => {
    if (!fini) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onNext();
      }
    };
    const id = window.setTimeout(() => window.addEventListener('keydown', on), 250);
    return () => (window.clearTimeout(id), window.removeEventListener('keydown', on));
  }, [fini, onNext]);

  const pourquoi = () =>
    ouvrirJarvis({
      question: `Explique-moi pas à pas ce calcul de tête et l’erreur que j’ai pu faire. Énoncé : « ${it.enonce} »`,
      contexte: {
        sujet: 'l’exercice Calcul de tête du pilote (EOPN-012, entraînement)',
        faits: [
          `Énoncé : ${it.enonce}`,
          `Réponse de l’élève : ${saisie} ${it.unite}${it.sens && sens !== null ? ` (${it.sens.choix[sens]})` : ''}.`,
          `Règle de tête : ${it.etapes.join(' ')}`,
          `Valeur exacte : ${it.exactCalcul}.`,
          `Réponses acceptées : de ${fr(it.exact - it.tolerance, it.dec)} à ${fr(it.exact + it.tolerance, it.dec)} ${it.unite}.`,
        ].join('\n'),
      },
      envoyer: true,
    });

  const sources = it.sources.flatMap((id) => {
    const s = REGISTRE.sources.get(id);
    return s ? [{ titre: s.titre, editeur: s.editeur, url: s.url ?? null }] : [];
  });

  return (
    <div className="ct">
      <article className={`ct-carte${fini ? ' fini' : ''}`}>
        <div className="ct-tete">
          <span className="mono ct-kick">
            {NOMS_FAMILLES[it.famille].toUpperCase()} · ÉCHELON {it.echelon}
            {review ? ' · REVANCHE' : ''}
          </span>
          <Chrono cible={it.cibleS} arret={ms} />
        </div>
        <div className="ct-corps">
          <p className="serif ct-enonce">{it.enonce}</p>
          {it.schema && (it.schema.k !== 'calage' || fini) && <SchemaVol s={it.schema} revele={fini} />}
        </div>
      </article>

      {valeur === null ? (
        <div className="ct-rep">
          <ConfidencePicker value={conf} onChange={setConf} />
          <div className={`ct-saisie${conf ? '' : ' off'}`}>
            <span className="mono faint ct-unite">TA RÉPONSE, EN {it.unite.toUpperCase()}</span>
            <NumberEntry value={saisie} onChange={setSaisie} onSubmit={valider} disabled={!conf} signe={it.signe} />
          </div>
          {!conf && <p className="mono faint ob-hint">DÉCLARE TA CONFIANCE POUR RÉPONDRE</p>}
        </div>
      ) : attendSens && it.sens ? (
        <div className="ct-sens">
          <span className="cap accent">{it.sens.question}</span>
          <div className="ct-sens-b">
            {it.sens.choix.map((c, i) => (
              <button key={c} type="button" className="pe-b press" onClick={() => setSens(i as 0 | 1)}>
                <span className="serif">{c}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        issue && (
          <Verdict
            issue={issue}
            attendu={
              <>
                {fr(it.exact, it.dec)} {it.unite}
                {it.sens && <span className="ct-att-sens"> · {it.sens.choix[it.sens.bon].replace('Je suis ', '').toLowerCase()}</span>}
              </>
            }
            ecart={
              <span className="ct-ecart">
                <span>
                  Ta réponse : {saisie} {it.unite}
                  {sensFaux ? ' · sens inversé' : ''}
                </span>
                <span className="mono faint">
                  ACCEPTÉ DE {fr(it.exact - it.tolerance, it.dec)} À {fr(it.exact + it.tolerance, it.dec)} · {fr((ms ?? 0) / 1000, 0)} S / CIBLE {it.cibleS} S
                </span>
              </span>
            }
            pourquoi={
              <span className="ct-etapes">
                {it.etapes.map((e, i) => (
                  <span key={i} className="ct-etape">
                    <span className="mono ct-num">{i + 1}</span>
                    {e}
                  </span>
                ))}
                <span className="ct-exact">
                  <span className="mono ct-num">=</span>
                  Exact : {it.exactCalcul}.
                </span>
              </span>
            }
            source={
              <SourceTag
                statut="calcule"
                methode={it.sources.length ? 'atmosphère type OACI' : 'trigonométrie et unités'}
                sources={sources}
              />
            }
            actions={
              <>
                {issue !== 'juste' && (
                  <button type="button" className="btn ghost" onClick={pourquoi}>
                    Pourquoi ? · JARVIS
                  </button>
                )}
                <button type="button" className="btn" onClick={onNext} autoFocus>
                  {last ? 'Terminer' : 'Énoncé suivant'}
                </button>
              </>
            }
          />
        )
      )}
    </div>
  );
}

/** Chrono discret : barre qui se remplit jusqu'au temps cible, puis passe en ambre (90 ms par pas d'affichage). */
function Chrono({ cible, arret }: { cible: number; arret: number | null }) {
  const t0 = useRef(performance.now());
  const [s, setS] = useState(0);
  useEffect(() => {
    if (arret !== null) {
      setS(Math.round(arret / 1000));
      return;
    }
    const id = window.setInterval(() => setS((performance.now() - t0.current) / 1000), 250);
    return () => window.clearInterval(id);
  }, [arret]);
  const k = Math.min(1, s / cible);
  return (
    <span className={`ct-chrono${s > cible ? ' tard' : ''}`} role="timer" aria-label={`${Math.floor(s)} secondes sur ${cible}`}>
      <span className="ct-chrono-barre">
        <span style={{ transform: `scaleX(${k})` }} />
      </span>
      <span className="mono">
        {Math.floor(s)} / {cible} S
      </span>
    </span>
  );
}

// ---------- Schémas ----------

function Svg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg className="ct-schema" viewBox="0 0 320 160" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

function SchemaVol({ s, revele }: { s: Schema; revele: boolean }) {
  const R = revele ? ' ct-trace' : '';
  switch (s.k) {
    case 'route': {
      // Échelle verticale exagérée : l'angle est lisible même à 2°.
      const x0 = 28;
      const L = s.cap ? 130 : 250;
      const ex = 4;
      const y0 = 92;
      const yP = y0 - Math.min(70, (s.e / s.d) * L * ex);
      return (
        <Svg label="Route prévue et route suivie">
          <line x1={x0} y1={y0} x2={300} y2={y0} className="ct-l-ref" />
          <text x={300} y={y0 + 16} className="ct-t" textAnchor="end">
            ROUTE PRÉVUE
          </text>
          <line x1={x0} y1={y0} x2={x0 + L} y2={yP} className="ct-l" />
          <circle cx={x0} cy={y0} r={3.5} className="ct-pt" />
          <circle cx={x0 + L} cy={yP} r={4} className="ct-pt ct-av" />
          <line x1={x0 + L} y1={y0} x2={x0 + L} y2={yP} className="ct-l-cote" />
          <text x={x0 + L + 6} y={(y0 + yP) / 2 + 4} className="ct-t">
            {s.e} NM
          </text>
          <text x={x0 + L / 2} y={y0 + 16} className="ct-t" textAnchor="middle">
            {s.d} NM
          </text>
          {s.cap && <line x1={x0 + L} y1={yP} x2={x0 + 2 * L} y2={y0} className={`ct-l-corr${R}`} />}
          {revele && (
            <>
              <path d={`M ${x0 + 46} ${y0} A 46 46 0 0 0 ${x0 + 46 * Math.cos(Math.atan2(y0 - yP, L))} ${y0 - 46 * Math.sin(Math.atan2(y0 - yP, L))}`} className={`ct-arc${R}`} />
              <text x={x0 + 52} y={y0 - 8} className="ct-t ct-t-acc">
                {fr((60 * s.e) / s.d, 1)}°
              </text>
              {s.cap && (
                <text x={318} y={yP + 4} className="ct-t ct-t-acc" textAnchor="end">
                  CORRECTION × 2
                </text>
              )}
            </>
          )}
          <text x={8} y={152} className="ct-t ct-t-faint">
            ÉCHELLE VERTICALE EXAGÉRÉE
          </text>
        </Svg>
      );
    }
    case 'vent': {
      const cx = 160;
      const cy = 128;
      const a = s.theta * (Math.PI / 180);
      const len = 96;
      // Côté d'où vient le vent (droite si inconnu). Le vecteur vent va de T (au vent) vers la piste ;
      // ses composantes forment le triangle : travers en haut, face le long de l'axe.
      const cote = s.qfu !== undefined && s.dir !== undefined ? Math.sign((((s.dir - s.qfu + 540) % 360) + 360) % 360 - 180) || 1 : 1;
      const tx = cx + cote * len * Math.sin(a);
      const ty = cy - len * Math.cos(a);
      // Vent presque plein travers : pas la place à côté de la flèche, l'étiquette passe dessous, calée au bord du cadre.
      const auBord = Math.abs(tx - cx) > 75;
      return (
        <Svg label="Piste et vent">
          <defs>
            <marker id="ct-fl" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="ct-fleche" />
            </marker>
          </defs>
          <rect x={cx - 8} y={10} width={16} height={146} className="ct-piste" />
          <line x1={cx} y1={16} x2={cx} y2={150} className="ct-axe" />
          {s.qfu !== undefined && (
            <text x={cx - cote * 14} y={150} className="ct-t" textAnchor={cote > 0 ? 'end' : 'start'}>
              PISTE {String(s.qfu).padStart(3, '0')}°
            </text>
          )}
          <line x1={tx} y1={ty} x2={cx} y2={cy} className="ct-vent" markerEnd="url(#ct-fl)" />
          <text x={auBord ? cx + cote * 156 : tx + cote * 6} y={ty + (auBord ? 18 : 14)} className="ct-t" textAnchor={cote > 0 !== auBord ? 'start' : 'end'}>
            {s.v} KT · {s.theta}°
          </text>
          {revele && (
            <>
              {Math.abs(tx - cx) > 1 && <line x1={tx} y1={ty} x2={cx} y2={ty} className={`ct-l-trav${R}`} />}
              <text x={(tx + cx) / 2} y={ty - 7} className="ct-t ct-t-acc" textAnchor="middle">
                TRAVERS {fr(s.travers, 1)} KT
              </text>
              {s.face > 0.5 && <line x1={cx} y1={ty} x2={cx} y2={cy} className={`ct-l-face${R}`} />}
              {s.face > 0.5 && (
                <text x={cx - cote * 12} y={(ty + cy) / 2 + 4} className="ct-t" textAnchor={cote > 0 ? 'end' : 'start'}>
                  FACE {fr(s.face, 1)} KT
                </text>
              )}
            </>
          )}
        </Svg>
      );
    }
    case 'pente': {
      // Angle dessiné à 12° pour la lisibilité (le vrai plan fait 3°).
      const x0 = 20;
      const x1 = 290;
      const y1 = 128;
      const y0 = y1 - (x1 - x0) * Math.tan((12 * Math.PI) / 180);
      return (
        <Svg label="Plan de descente">
          <line x1={0} y1={y1} x2={320} y2={y1} className="ct-sol" />
          <line x1={x0} y1={y0} x2={x1} y2={y1} className="ct-l" />
          <circle cx={x0 + 60} cy={y0 + 60 * Math.tan((12 * Math.PI) / 180)} r={4} className="ct-pt ct-av" />
          <text x={x1 - 60} y={y1 - 6} className="ct-t">
            3°
          </text>
          <text x={x0 + 70} y={y0 + 4} className="ct-t">
            {s.gs} KT SOL
          </text>
          {revele && (
            <>
              <line x1={x0 + 60} y1={y0 + 60 * Math.tan((12 * Math.PI) / 180) + 8} x2={x0 + 60} y2={y0 + 60 * Math.tan((12 * Math.PI) / 180) + 40} className={`ct-l-face${R}`} />
              <text x={x0 + 68} y={y0 + 60 * Math.tan((12 * Math.PI) / 180) + 32} className="ct-t ct-t-acc">
                ≈ {fr(Math.round(s.taux / 10) * 10)} FT/MIN
              </text>
            </>
          )}
          <text x={8} y={152} className="ct-t ct-t-faint">
            PENTE EXAGÉRÉE
          </text>
        </Svg>
      );
    }
    case 'isa': {
      // Altitude 0 → 45 000 ft en ordonnée, température − 70 → + 30 °C en abscisse.
      const X = (t: number) => 30 + ((t + 70) / 100) * 270;
      const Y = (ft: number) => 140 - (ft / 45000) * 124;
      const trop = 36089;
      const y = Y(s.fl * 100);
      return (
        <Svg label="Atmosphère type">
          <line x1={X(-70)} y1={140} x2={X(30)} y2={140} className="ct-sol" />
          <line x1={X(0)} y1={16} x2={X(0)} y2={140} className="ct-axe" />
          <text x={X(0) + 4} y={26} className="ct-t ct-t-faint">
            0 °C
          </text>
          <polyline points={`${X(15)},${Y(0)} ${X(-56.5)},${Y(trop)} ${X(-56.5)},${Y(45000)}`} className="ct-l" />
          <text x={X(15) + 4} y={Y(0) - 4} className="ct-t">
            15 °C
          </text>
          <text x={X(-56.5) + 4} y={Y(42000)} className="ct-t">
            −56,5 °C
          </text>
          <line x1={X(-70)} y1={y} x2={X(30)} y2={y} className="ct-l-ref" />
          <text x={X(30)} y={y - 4} className="ct-t" textAnchor="end">
            FL {String(s.fl).padStart(3, '0')}
          </text>
          {revele && (
            <>
              <circle cx={X(s.t)} cy={y} r={4.5} className={`ct-pt ct-av${R}`} />
              <text x={X(s.t) > 150 ? X(s.t) - 6 : X(s.t) + 6} y={y + 16} className="ct-t ct-t-acc" textAnchor={X(s.t) > 150 ? 'end' : 'start'}>
                ISA {fr(s.t, 1)} °C
              </text>
              {s.mesure !== undefined && (
                <>
                  <line x1={X(s.t)} y1={y} x2={X(s.mesure)} y2={y} className={`ct-l-trav${R}`} />
                  <circle cx={X(s.mesure)} cy={y} r={4} className="ct-pt" />
                </>
              )}
            </>
          )}
        </Svg>
      );
    }
    case 'virage': {
      const cx = s.bank !== undefined ? 110 : 160;
      const cy = 82;
      const rr = 56;
      return (
        <Svg label="Virage au taux standard">
          <circle cx={cx} cy={cy} r={rr} className="ct-l-ref" />
          <circle cx={cx} cy={cy - rr} r={4} className="ct-pt ct-av" />
          <text x={cx} y={cy + rr + 16} className="ct-t ct-t-faint" textAnchor="middle">
            3°/S · 2 MIN
          </text>
          {revele && s.rayon !== undefined && (
            <>
              <line x1={cx} y1={cy} x2={cx + rr} y2={cy} className={`ct-l-trav${R}`} />
              <text x={cx + rr + 6} y={cy + 4} className="ct-t ct-t-acc">
                R ≈ {fr(s.rayon, 2)} NM
              </text>
            </>
          )}
          {s.bank !== undefined && (
            <g transform="translate(250 82)">
              <line x1={-50} y1={0} x2={50} y2={0} className="ct-l-ref" />
              {revele && (
                <>
                  <g className={`ct-fondu${R}`} transform={`rotate(${-s.bank})`}>
                    <line x1={-42} y1={0} x2={42} y2={0} className="ct-aile" />
                    <circle cx={0} cy={0} r={3} className="ct-pt ct-av" />
                  </g>
                  <text x={0} y={40} className="ct-t ct-t-acc" textAnchor="middle">
                    {fr(s.bank, 1)}°
                  </text>
                </>
              )}
            </g>
          )}
        </Svg>
      );
    }
    case 'calage': {
      // Le QNH est la pression au niveau de la mer ; la surface du calage affiché est plus bas si le calage est trop fort.
      const yMer = 92;
      const yCal = s.q1 > s.q2 ? yMer + 34 : yMer - 34;
      return (
        <Svg label="Calage altimétrique">
          <line x1={20} y1={yMer} x2={300} y2={yMer} className="ct-sol" />
          <text x={22} y={yMer - 5} className="ct-t ct-t-acc">
            MER · QNH {fr(s.q2)} HPA
          </text>
          <line x1={20} y1={yCal} x2={300} y2={yCal} className="ct-l-ref" />
          <text x={22} y={yCal - 5} className="ct-t">
            ZÉRO DE L’ALTIMÈTRE · {fr(s.q1)} HPA
          </text>
          <line x1={250} y1={yCal} x2={250} y2={yMer} className={`ct-l-face${R}`} />
          <text x={258} y={(yCal + yMer) / 2 + 4} className="ct-t ct-t-acc">
            ≈ {fr(Math.round(s.ecart))} FT
          </text>
          <text x={8} y={152} className="ct-t ct-t-faint">
            {s.plusBas ? 'CALAGE TROP FORT : TU ES PLUS BAS QU’AFFICHÉ' : 'CALAGE TROP FAIBLE : TU ES PLUS HAUT QU’AFFICHÉ'}
          </text>
        </Svg>
      );
    }
    case 'tas': {
      const max = Math.max(s.tas, s.cas) * 1.1;
      const W = (v: number) => (v / max) * 240;
      return (
        <Svg label="Vitesse conventionnelle et vitesse vraie">
          <text x={16} y={52} className="ct-t">
            CAS
          </text>
          <rect x={56} y={40} width={W(s.cas)} height={16} className="ct-barre" />
          <text x={60 + W(s.cas)} y={52} className="ct-t">
            {s.cas} KT
          </text>
          <text x={16} y={96} className="ct-t">
            TAS
          </text>
          {revele ? (
            <>
              <rect x={56} y={84} width={W(s.tas)} height={16} className={`ct-barre ct-barre-acc${R}`} />
              <text x={60 + W(s.tas)} y={96} className="ct-t ct-t-acc">
                {fr(s.tas)} KT
              </text>
            </>
          ) : (
            <text x={60} y={96} className="ct-t ct-t-acc">
              ?
            </text>
          )}
          <text x={16} y={140} className="ct-t ct-t-faint">
            À {fr(s.alt)} FT, AIR MOINS DENSE : TAS &gt; CAS
          </text>
        </Svg>
      );
    }
  }
}
