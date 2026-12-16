import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BASES, CARTE, FRANCE_PATH, VOISINS_PATH } from '../../../src/geo/carte-data';
import { ConfidencePicker, HoloPanel, HoloRange, Pourquoi, Reticle, RingGauge, SourceTag, Verdict, type Confiance, type Issue } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { SRC } from '../data/sources';

export type ExoId = 'carte' | 'assoc' | 'estim';

interface Res {
  issue: Issue;
  conf: Confiance;
}

const EXOS: { id: ExoId; label: string; format: string }[] = [
  { id: 'carte', label: 'Pose la base', format: 'carte · placer' },
  { id: 'assoc', label: 'Relie l’escadron', format: 'association' },
  { id: 'estim', label: 'Estime', format: 'nombre · tolérance' },
];

/** « Proche » n'est jamais stocké : il se calcule depuis l'écart et la tolérance (juste ≤ tol, proche ≤ 2 × tol). */
export const issueDe = (ecart: number, tol: number): Issue => (ecart <= tol ? 'juste' : ecart <= 2 * tol ? 'proche' : 'faux');

export function Entrainement({ exo, setExo }: { exo: ExoId; setExo: (e: ExoId) => void }) {
  return (
    <div className="page entr">
      <div className="seg" role="tablist" aria-label="Exercice">
        {EXOS.map((e) => (
          <button
            key={e.id}
            type="button"
            role="tab"
            aria-selected={exo === e.id}
            className={exo === e.id ? 'on' : ''}
            onClick={() => (setExo(e.id), signal('tick'))}
          >
            <span>{e.label}</span>
            <span className="mono seg-f">{e.format}</span>
          </button>
        ))}
      </div>
      {exo === 'carte' && <ExoCarte key="carte" />}
      {exo === 'assoc' && <ExoAssoc key="assoc" />}
      {exo === 'estim' && <ExoEstim key="estim" />}
    </div>
  );
}

/* ---------- Bandeau HUD commun ---------- */
function useChrono(actif: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!actif) return;
    const t0 = performance.now() - t * 1000;
    const id = setInterval(() => setT((performance.now() - t0) / 1000), 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif]);
  return [t, () => setT(0)] as const;
}

function Hud({ i, n, res, t, cible }: { i: number; n: number; res: Res[]; t: number; cible: number }) {
  const justes = res.filter((r) => r.issue === 'juste').length;
  return (
    <div className="hud">
      <RingGauge value={(i + (res.length > i ? 1 : 0)) / n} size={56} ticks={n} label={`Item ${i + 1} sur ${n}`}>
        <span className="mono hud-n">
          {Math.min(i + 1, n)}/{n}
        </span>
      </RingGauge>
      <div className="hud-cell">
        <span className="cap faint">Justes</span>
        <span className="mono hud-v">{justes}</span>
      </div>
      <div className="hud-cell">
        <span className="cap faint">Temps</span>
        <span className={`mono hud-v${t > cible ? ' over' : ''}`}>{t.toFixed(0)} s</span>
      </div>
      <div className="hud-trail" aria-label="Résultats">
        {Array.from({ length: n }, (_, k) => (
          <span key={k} className={`trail ${res[k]?.issue ?? (k === i ? 'cur' : '')}`} />
        ))}
      </div>
    </div>
  );
}

export function Bilan({ res, rejouer, titre }: { res: Res[]; rejouer: () => void; titre: string }) {
  const n = res.length;
  const justes = res.filter((r) => r.issue === 'juste').length;
  const ligne = (c: Confiance, l: string) => {
    const s = res.filter((r) => r.conf === c);
    return (
      <tr key={c}>
        <th scope="row">{l}</th>
        <td className="mono">{s.length}</td>
        <td className="mono">{s.filter((r) => r.issue === 'juste').length}</td>
        <td className="mono">{s.length ? Math.round((s.filter((r) => r.issue === 'juste').length / s.length) * 100) + ' %' : '–'}</td>
      </tr>
    );
  };
  const surFaux = res.filter((r) => r.conf === 'sur' && r.issue === 'faux').length;
  useEffect(() => signal('fin'), []);
  return (
    <HoloPanel kicker="Débriefing" title={titre} from="top" className="bilan-panel">
      <div className="bilan-grid">
        <RingGauge value={n ? justes / n : 0} size={132} tone={justes / n >= 0.8 ? 'ok' : 'accent'}>
          <span className="mono bilan-ring">
            {justes}/{n}
          </span>
        </RingGauge>
        <div>
          <table className="calib">
            <caption className="cap faint">Calibration : ta confiance valait-elle quelque chose ?</caption>
            <thead>
              <tr>
                <th>Confiance</th>
                <th>Items</th>
                <th>Justes</th>
                <th>Taux</th>
              </tr>
            </thead>
            <tbody>{[ligne('sur', 'Sûr'), ligne('hesitant', 'Hésitant'), ligne('hasard', 'Au hasard')]}</tbody>
          </table>
          <p className="muted small">
            {surFaux > 0
              ? `${surFaux} erreur${surFaux > 1 ? 's' : ''} « sûr » : ce sont tes fausses certitudes, elles passent en tête des révisions.`
              : 'Aucune fausse certitude. Les items justes « au hasard » reviendront quand même vite.'}
          </p>
        </div>
      </div>
      <div className="row-actions">
        <button type="button" className="btn" onClick={rejouer}>
          Rejouer
        </button>
      </div>
    </HoloPanel>
  );
}

/* ======================= CARTE : placer une base ======================= */
const CARTE_ITEMS = ['ba705', 'ba113', 'ba118', 'ba133', 'ba701'].map((id) => BASES.find((b) => b.id === id)!);
const TOL_KM = 40;
const GRID = (() => {
  let d = '';
  for (let x = 100; x < CARTE.w; x += 100) d += `M${x} 0 V${CARTE.h} `;
  for (let y = 100; y < CARTE.h; y += 100) d += `M0 ${y} H${CARTE.w} `;
  return d;
})();

function ExoCarte() {
  const [i, setI] = useState(0);
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [lock, setLock] = useState(false);
  const [res, setRes] = useState<Res[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const fini = res.length === CARTE_ITEMS.length && !lock;
  const [t, resetT] = useChrono(!lock && !fini);
  const b = CARTE_ITEMS[Math.min(i, CARTE_ITEMS.length - 1)];
  const ecart = pin ? Math.hypot(pin.x - b.x, pin.y - b.y) : 0;
  const issue = issueDe(ecart, TOL_KM);

  const tap = (e: React.PointerEvent<SVGSVGElement>) => {
    if (lock) return;
    const s = svg.current!;
    const p = s.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const q = p.matrixTransform(s.getScreenCTM()!.inverse());
    setPin({ x: q.x, y: q.y });
    signal('tick');
  };
  const valider = () => {
    if (!pin || !conf) return;
    setLock(true);
    setRes((r) => [...r, { issue, conf }]);
    signal('lock');
    setTimeout(() => signal(issue === 'faux' ? 'faux' : 'juste'), 380);
  };
  const suivant = () => {
    setLock(false);
    setPin(null);
    setConf(null);
    setI((x) => x + 1);
    resetT();
  };
  if (fini) return <Bilan res={res} titre="Carte : 5 bases posées" rejouer={() => (setRes([]), setI(0), resetT())} />;
  const pct = (x: number, y: number) => ({ x: (x / CARTE.w) * 100, y: (y / CARTE.h) * 100 });
  return (
    <div className="split exo">
      <div className="split-fig carte-fig">
        <div className="carte-box">
          <svg
            ref={svg}
            viewBox={`0 0 ${CARTE.w} ${CARTE.h}`}
            className="carte-svg"
            onPointerDown={tap}
            role="img"
            aria-label="Carte de France sans noms. Touche pour poser la base."
          >
            <path d={GRID} className="c-grid" />
            <path d={VOISINS_PATH} className="c-voisins" />
            <path d={FRANCE_PATH} className="c-france" />
            {lock && pin && (
              <>
                <circle cx={b.x} cy={b.y} r={TOL_KM} className="c-tol" />
                <line x1={pin.x} y1={pin.y} x2={b.x} y2={b.y} className={`c-ecart tracer ${issue}`} style={{ ['--len' as string]: Math.ceil(ecart) + 4 }} />
              </>
            )}
            {pin && (
              <g className={`c-pin${lock ? ' locked' : ''}`} transform={`translate(${pin.x} ${pin.y})`}>
                <circle r="16" />
                <path d="M-26 0 H-8 M8 0 H26 M0 -26 V-8 M0 8 V26" />
              </g>
            )}
          </svg>
          {lock && <Reticle {...pct(b.x, b.y)} size={40} tone={issue === 'faux' ? 'bad' : 'ok'} label={`BA ${b.num} ${b.nom}`} playKey={i} />}
        </div>
      </div>
      <div className="split-side">
        <Hud i={i} n={CARTE_ITEMS.length} res={res} t={t} cible={12} />
        <span className="cap accent">Placer</span>
        <h2 className="serif q-title">
          Pose la <span className="nowrap">BA {b.num}</span> {b.nom}.
        </h2>
        <p className="muted">Touche la carte. Tu peux corriger avant de verrouiller. Tolérance : {TOL_KM} km.</p>
        {pin && !lock && <ConfidencePicker value={conf} onChange={setConf} />}
        {!lock && (
          <div className="row-actions">
            <button type="button" className="btn" disabled={!pin || !conf} onClick={valider}>
              Verrouiller
            </button>
          </div>
        )}
        {lock && (
          <Verdict
            issue={issue}
            attendu={`${Math.round(ecart)} km`}
            ecart={issue === 'juste' ? 'dans la tolérance' : issue === 'proche' ? 'moins de deux fois la tolérance' : `tolérance : ${TOL_KM} km`}
            pourquoi={REPERES[b.id]}
            source={<SourceTag statut="secondaire" sources={[SRC.zcard]} date={SRC.zcard.consulte} />}
            playKey={i}
            actions={
              <>
                <button type="button" className="btn" onClick={suivant}>
                  {i + 1 < CARTE_ITEMS.length ? 'Suivant' : 'Débriefing'}
                </button>
                {issue !== 'juste' && (
                  <Pourquoi
                    sujet={`Correction : BA ${b.num} ${b.nom}`}
                    question={`Pourquoi ma position est-elle à ${Math.round(ecart)} km de la BA ${b.num} ${b.nom}, et comment la placer sans hésiter ?`}
                    faits={[
                      { id: 'item', texte: `Consigne : poser la BA ${b.num} ${b.nom} sur la carte, tolérance ${TOL_KM} km`, statut: 'calcule' },
                      { id: 'ecart', texte: `Ta position est à ${Math.round(ecart)} km de la base`, statut: 'calcule' },
                      {
                        id: 'repere',
                        texte: REPERES[b.id],
                        statut: 'secondaire',
                        source: { titre: SRC.zcard.titre, editeur: SRC.zcard.editeur, date: SRC.zcard.consulte, url: SRC.zcard.url ?? undefined },
                      },
                    ]}
                  />
                )}
              </>
            }
          />
        )}
      </div>
    </div>
  );
}

// Repères géographiques simples (aide-mémoire, pas des faits chiffrés).
const REPERES: Record<string, string> = {
  ba705: 'Tours, sur la Loire. C’est là que se passe le CSSA : à connaître sans hésiter.',
  ba113: 'Saint-Dizier, en Haute-Marne, entre Paris et Nancy : base Rafale du Grand Est.',
  ba118: 'Mont-de-Marsan, dans les Landes, au sud de Bordeaux.',
  ba133: 'Nancy-Ochey, au sud-ouest de Nancy, en Lorraine : base du Mirage 2000D.',
  ba701: 'Salon-de-Provence, entre Avignon et Marseille : l’École de l’air et de l’espace.',
};

/* ======================= ASSOCIATION : escadron ↔ base ======================= */
const PAIRES: [string, string][] = [
  ['EC 1/4 « Gascogne »', 'BA 113 Saint-Dizier'],
  ['EC 3/30 « Lorraine »', 'BA 118 Mont-de-Marsan'],
  ['EC 3/3 « Ardennes »', 'BA 133 Nancy-Ochey'],
  ['EC 1/2 « Cigognes »', 'BA 116 Luxeuil'],
  ['EC 1/7 « Provence »', 'BA 104 Al Dhafra (Émirats)'],
];
const DROITE = [3, 0, 4, 1, 2].map((k) => PAIRES[k][1]);

function ExoAssoc() {
  const [liens, setLiens] = useState<Record<number, number>>({});
  const [g, setG] = useState<number | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [valide, setValide] = useState(false);
  const [geo, setGeo] = useState<{ l: { x: number; y: number }[]; r: { x: number; y: number }[] }>({ l: [], r: [] });
  const box = useRef<HTMLDivElement>(null);
  const [t] = useChrono(!valide);
  const complet = Object.keys(liens).length === PAIRES.length;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const mesure = () => {
      const o = el.getBoundingClientRect();
      const pts = (sel: string) =>
        [...el.querySelectorAll<HTMLElement>(sel)].map((n) => {
          const r = n.getBoundingClientRect();
          return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 };
        });
      setGeo({ l: pts('.dot-l'), r: pts('.dot-r') });
    };
    mesure();
    const ro = new ResizeObserver(mesure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const juste = (l: number) => PAIRES[l][1] === DROITE[liens[l]];
  const nbJustes = PAIRES.filter((_, l) => juste(l)).length;
  const issue: Issue = nbJustes === PAIRES.length ? 'juste' : nbJustes >= PAIRES.length - 1 ? 'proche' : 'faux';

  const lier = (r: number) => {
    if (g === null || valide) return;
    const n = { ...liens };
    for (const k of Object.keys(n)) if (n[+k] === r) delete n[+k];
    n[g] = r;
    setLiens(n);
    setG(null);
    signal('lock');
  };
  const courbe = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = (b.x - a.x) * 0.45;
    return `M${a.x} ${a.y} C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
  };
  return (
    <div className="split exo">
      <div className="split-fig assoc-fig">
        <div className="assoc" ref={box}>
          <svg className="assoc-wires" aria-hidden="true">
            {geo.l.length > 0 &&
              Object.entries(liens).map(([l, r]) => {
                const a = geo.l[+l];
                const b = geo.r[r];
                if (!a || !b) return null;
                const cls = valide ? (juste(+l) ? 'ok' : 'bad') : '';
                return <path key={`${l}-${r}`} d={courbe(a, b)} className={`wire tracer ${cls}`} style={{ ['--len' as string]: 900 }} />;
              })}
            {valide &&
              PAIRES.map(([, droite], l) => {
                if (juste(l)) return null;
                const a = geo.l[l];
                const b = geo.r[DROITE.indexOf(droite)];
                return a && b ? <path key={`c${l}`} d={courbe(a, b)} className="wire fix tracer" style={{ ['--len' as string]: 900 }} /> : null;
              })}
          </svg>
          <ul className="assoc-col">
            {PAIRES.map(([gauche], l) => (
              <li key={gauche}>
                <button
                  type="button"
                  className={`node${g === l ? ' armed' : ''}${liens[l] !== undefined ? ' linked' : ''}${valide ? (juste(l) ? ' ok' : ' bad') : ''}`}
                  onClick={() => !valide && (setG(g === l ? null : l), signal('tick'))}
                  aria-pressed={g === l}
                >
                  <span>{gauche}</span>
                  <i className="dot dot-l" />
                </button>
              </li>
            ))}
          </ul>
          <ul className="assoc-col r">
            {DROITE.map((d, r) => (
              <li key={d}>
                <button
                  type="button"
                  className={`node${g !== null ? ' target' : ''}${Object.values(liens).includes(r) ? ' linked' : ''}`}
                  onClick={() => lier(r)}
                  disabled={valide}
                >
                  <i className="dot dot-r" />
                  <span>{d}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="split-side">
        <Hud i={0} n={1} res={valide && conf ? [{ issue, conf }] : []} t={t} cible={40} />
        <span className="cap accent">Association</span>
        <h2 className="serif q-title">Relie chaque escadron à sa base.</h2>
        <p className="muted">Touche un escadron, puis sa base. Touche à nouveau pour changer.</p>
        {complet && !valide && <ConfidencePicker value={conf} onChange={setConf} />}
        {!valide && (
          <div className="row-actions">
            <button type="button" className="btn" disabled={!complet || !conf} onClick={() => (setValide(true), signal(issue === 'faux' ? 'faux' : 'juste'))}>
              Valider
            </button>
            <button type="button" className="btn ghost" onClick={() => (setLiens({}), setG(null))}>
              Effacer
            </button>
          </div>
        )}
        {valide && (
          <Verdict
            issue={issue}
            attendu={`${nbJustes} / ${PAIRES.length}`}
            ecart={nbJustes < PAIRES.length ? 'Les bonnes liaisons sont tracées en pointillé.' : undefined}
            pourquoi="Piège classique : l’EC 1/7 « Provence » n’est pas en métropole, il est sur la base aérienne projetée d’Al Dhafra, aux Émirats arabes unis."
            source={<SourceTag statut="secondaire" sources={[SRC.synthese2025]} date="2025-01-01" />}
            actions={
              <button type="button" className="btn" onClick={() => (setValide(false), setLiens({}), setConf(null))}>
                Rejouer
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}

/* ======================= NOMBRE : estimation avec tolérance ======================= */
const tours = BASES.find((b) => b.id === 'ba705')!;
const mdm = BASES.find((b) => b.id === 'ba118')!;
const DIST = Math.round(Math.hypot(tours.x - mdm.x, tours.y - mdm.y));

interface Estim {
  q: string;
  unite: string;
  min: number;
  max: number;
  step: number;
  rep: number;
  tol: number;
  marks: number[];
  dec: number;
  source: ReactNode;
  pourquoi: string;
}
const ESTIMS: Estim[] = [
  {
    q: 'Envergure du Rafale ?',
    unite: 'm',
    min: 5,
    max: 20,
    step: 0.1,
    rep: 10.9,
    tol: 0.5,
    marks: [5, 10, 15, 20],
    dec: 1,
    source: <SourceTag statut="constructeur" sources={[SRC.dassault]} date={SRC.dassault.consulte} />,
    pourquoi: 'Repère : un Rafale tient à peu près dans un carré de 11 m de côté sur 15 m de long.',
  },
  {
    q: 'Masse maximale au décollage du Rafale ?',
    unite: 't',
    min: 10,
    max: 40,
    step: 0.5,
    rep: 24.5,
    tol: 1.5,
    marks: [10, 20, 30, 40],
    dec: 1,
    source: <SourceTag statut="constructeur" sources={[SRC.dassault]} date={SRC.dassault.consulte} />,
    pourquoi: 'Environ 10 t à vide selon le constructeur : la charge (carburant, armement) peut plus que doubler la masse.',
  },
  {
    q: 'Distance à vol d’oiseau BA 705 Tours → BA 118 Mont-de-Marsan ?',
    unite: 'km',
    min: 100,
    max: 900,
    step: 10,
    rep: DIST,
    tol: 30,
    marks: [100, 300, 500, 700, 900],
    dec: 0,
    source: <SourceTag statut="calcule" methode="distance entre les positions de piste (carte Lambert-93 de l’appli)" />,
    pourquoi: 'Repère : la France métropolitaine fait environ 1 000 km de large. Tours → Landes, c’est un peu moins de la moitié.',
  },
];

function ExoEstim() {
  const [i, setI] = useState(0);
  const it = ESTIMS[Math.min(i, ESTIMS.length - 1)];
  const [v, setV] = useState(() => (it.min + it.max) / 2);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [lock, setLock] = useState(false);
  const [touche, setTouche] = useState(false);
  const [res, setRes] = useState<Res[]>([]);
  const fini = res.length === ESTIMS.length && !lock;
  const [t, resetT] = useChrono(!lock && !fini);
  const ecart = Math.abs(v - it.rep);
  const issue = issueDe(ecart, it.tol);
  const fmt = (x: number) => `${x.toLocaleString('fr-FR', { minimumFractionDigits: it.dec, maximumFractionDigits: it.dec })} ${it.unite}`;
  const pos = (x: number) => ((x - it.min) / (it.max - it.min)) * 100;
  if (fini)
    return (
      <Bilan
        res={res}
        titre="Estimation : 3 ordres de grandeur"
        rejouer={() => {
          setRes([]);
          setI(0);
          setV((ESTIMS[0].min + ESTIMS[0].max) / 2);
          resetT();
        }}
      />
    );
  return (
    <div className="split exo">
      <div className="split-fig estim-fig">
        <div className={`estim-read mono ${lock ? issue : ''}`}>{fmt(v)}</div>
        <div className={`estim-range${lock ? ' locked' : ''}`}>
          <HoloRange
            id={`estim-${i}`}
            label="Ton estimation"
            min={it.min}
            max={it.max}
            step={it.step}
            value={v}
            onChange={(x) => {
              setV(x);
              setTouche(true);
            }}
            format={(x) => (x === v ? fmt(x) : `${x}`)}
            marks={it.marks}
            disabled={lock}
          />
          {lock && (
            <div className="estim-truth" aria-hidden="true">
              <span className={`estim-gap ${issue}`} style={{ left: `${Math.min(pos(v), pos(it.rep))}%`, width: `${Math.abs(pos(v) - pos(it.rep))}%` }} />
              <span className="estim-tol" style={{ left: `${pos(it.rep - it.tol)}%`, width: `${pos(it.rep + it.tol) - pos(it.rep - it.tol)}%` }} />
              <span className="estim-mark" style={{ left: `${pos(it.rep)}%` }}>
                <b className="mono">{fmt(it.rep)}</b>
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="split-side">
        <Hud i={i} n={ESTIMS.length} res={res} t={t} cible={15} />
        <span className="cap accent">Ordre de grandeur</span>
        <h2 className="serif q-title">{it.q}</h2>
        <p className="muted">
          Glisse le curseur. Tolérance : ± {it.tol.toLocaleString('fr-FR')} {it.unite}.
        </p>
        {touche && !lock && <ConfidencePicker value={conf} onChange={setConf} />}
        {!lock && (
          <div className="row-actions">
            <button
              type="button"
              className="btn"
              disabled={!touche || !conf}
              onClick={() => {
                setLock(true);
                setRes((r) => [...r, { issue, conf: conf! }]);
                signal(issue === 'faux' ? 'faux' : 'juste');
              }}
            >
              Valider
            </button>
          </div>
        )}
        {lock && (
          <Verdict
            issue={issue}
            attendu={fmt(it.rep)}
            ecart={`Écart : ${fmt(ecart)}`}
            pourquoi={it.pourquoi}
            source={it.source}
            playKey={i}
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const n = ESTIMS[i + 1];
                  setLock(false);
                  setConf(null);
                  setTouche(false);
                  if (n) setV((n.min + n.max) / 2);
                  setI(i + 1);
                  resetT();
                }}
              >
                {i + 1 < ESTIMS.length ? 'Suivant' : 'Débriefing'}
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}
