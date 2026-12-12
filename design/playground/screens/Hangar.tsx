import { useEffect, useMemo, useRef, useState } from 'react';
import appareil from '../../../content/hangar/appareils/rafale-b.json';
import registre from '../../../content/hangar/sources.json';
import { ConfidencePicker, HoloPanel, SourceTag, Verdict, type Confiance, type Issue, type SourceRef, type Statut } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { Bilan } from './Entrainement';

// Planche technique du Hangar. Principe : plus de photo détourée. La vue principale est un plan 3 vues
// libre (Kaboldy, CC BY-SA 3.0), rendu en trait holo ; repères et cotes sont posés dans le repère du plan,
// donc exacts. Les photos restent plein cadre, en photothèque, liées à un repère quand elles le montrent.
// Les textes des repères et les chiffres viennent du contenu réel du fil Hangar (content/hangar).

type Famille = 'motorisation' | 'voilure' | 'capteurs' | 'emports' | 'ravitaillement' | 'cabine' | 'train';
const FAMILLES: { id: Famille; label: string }[] = [
  { id: 'motorisation', label: 'Moteurs' },
  { id: 'voilure', label: 'Voilure' },
  { id: 'capteurs', label: 'Capteurs' },
  { id: 'emports', label: 'Emports' },
  { id: 'ravitaillement', label: 'Ravitaillement' },
  { id: 'cabine', label: 'Cabine' },
  { id: 'train', label: 'Train' },
];

interface Pt {
  id: string; // id du repère dans le contenu
  x: number;
  y: number;
  famille: Famille;
  essentiel?: boolean;
}
interface Cote {
  spec: 'longueur' | 'hauteur' | 'envergure';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** décalage de la ligne de cote, en fraction de la vue, vers l'extérieur */
  cote: 'h' | 'v';
}
interface VuePlan {
  id: 'profil' | 'dessus' | 'face';
  titre: string;
  image: string;
  w: number;
  h: number;
  points: Pt[];
  cotes: Cote[];
}

// Bornes mesurées sur le plan (script de recadrage) : nez 0,0366, queue 0,9627, sol 0,9048, dérive 0,0934.
// Contrôle d'échelle : 1 366 px pour 15,30 m → hauteur 5,25 m (fiche 5,3 m) et envergure 10,91 m (fiche 10,90 m).
const VUES: VuePlan[] = [
  {
    id: 'profil',
    titre: 'Profil',
    image: './plans/rafale-b-profil.png',
    w: 1475,
    h: 578,
    points: [
      { id: 'radome', x: 0.075, y: 0.64, famille: 'capteurs', essentiel: true },
      { id: 'perche', x: 0.163, y: 0.455, famille: 'ravitaillement', essentiel: true },
      { id: 'verriere', x: 0.3, y: 0.445, famille: 'cabine', essentiel: true },
      { id: 'canard', x: 0.4, y: 0.553, famille: 'voilure' },
      { id: 'entree-air', x: 0.352, y: 0.665, famille: 'motorisation', essentiel: true },
      { id: 'derive', x: 0.87, y: 0.165, famille: 'capteurs', essentiel: true },
      { id: 'tuyeres', x: 0.885, y: 0.62, famille: 'motorisation', essentiel: true },
      { id: 'train-principal', x: 0.62, y: 0.845, famille: 'train' },
    ],
    cotes: [
      { spec: 'longueur', x1: 0.0366, y1: 0.955, x2: 0.9627, y2: 0.955, cote: 'h' },
      { spec: 'hauteur', x1: 0.985, y1: 0.0934, x2: 0.985, y2: 0.9048, cote: 'v' },
    ],
  },
  {
    id: 'dessus',
    titre: 'Dessus',
    image: './plans/rafale-b-dessus.png',
    w: 1475,
    h: 1083,
    points: [
      { id: 'radome', x: 0.065, y: 0.5, famille: 'capteurs' },
      { id: 'perche', x: 0.165, y: 0.405, famille: 'ravitaillement', essentiel: true },
      { id: 'verriere', x: 0.33, y: 0.5, famille: 'cabine', essentiel: true },
      { id: 'canard', x: 0.415, y: 0.31, famille: 'voilure', essentiel: true },
      { id: 'reservoir', x: 0.66, y: 0.248, famille: 'emports', essentiel: true },
      { id: 'tuyeres', x: 0.885, y: 0.445, famille: 'motorisation', essentiel: true },
    ],
    cotes: [
      { spec: 'longueur', x1: 0.0366, y1: 0.985, x2: 0.9627, y2: 0.985, cote: 'h' },
      { spec: 'envergure', x1: 0.985, y1: 0.0499, x2: 0.985, y2: 0.9492, cote: 'v' },
    ],
  },
  {
    id: 'face',
    titre: 'Face',
    image: './plans/rafale-b-face.png',
    w: 1050,
    h: 445,
    points: [
      { id: 'derive', x: 0.5, y: 0.17, famille: 'capteurs', essentiel: true },
      { id: 'verriere', x: 0.5, y: 0.6, famille: 'cabine' },
      { id: 'perche', x: 0.415, y: 0.575, famille: 'ravitaillement', essentiel: true },
      { id: 'canard', x: 0.32, y: 0.665, famille: 'voilure', essentiel: true },
      { id: 'radome', x: 0.5, y: 0.79, famille: 'capteurs', essentiel: true },
      { id: 'entree-air', x: 0.425, y: 0.86, famille: 'motorisation', essentiel: true },
    ],
    cotes: [{ spec: 'envergure', x1: 0.0362, y1: 0.97, x2: 0.9629, y2: 0.97, cote: 'h' }],
  },
];

interface Photo {
  src: string;
  legende: string;
  credit: string;
  url: string;
  reperes: string[];
}
const PHOTOS: Photo[] = [
  {
    src: './photos/rafale-b-ravitaillement.webp',
    legende: 'Rafale B après un ravitaillement en vol derrière un KC-135 américain, 17 mars 2013 : perche, bidons et armement sous voilure.',
    credit: 'US Air Force, domaine public (130317-F-BY961-185)',
    url: 'https://commons.wikimedia.org/wiki/File:A_French_air_force_Rafale_aircraft_breaks_formation_after_refueling_from_a_U.S._Air_Force_KC-135_Stratotanker_aircraft_assigned_to_the_351st_Expeditionary_Air_Refueling_Squadron_(EARS)_over_an_undisclosed_130317-F-BY961-185.jpg',
    reperes: ['perche', 'reservoir', 'verriere'],
  },
  {
    src: './photos/rafale-b-sol.webp',
    legende: 'Rafale B au sol devant un abri à Spangdahlem (Allemagne) : entrée d’air sous le canard, train principal, deux places.',
    credit: 'US Air Force, domaine public (DVIDS 8774582)',
    url: 'https://commons.wikimedia.org/wiki/File:Spangdahlem_Air_Base_hosts_French_Air_and_Space_Force_(8774582).jpg',
    reperes: ['entree-air', 'train-principal', 'verriere', 'canard'],
  },
];

/* ---------- Contenu réel ---------- */
interface RepereContenu {
  id: string;
  nom: string;
  court: string;
  explication: string;
  sources: string[];
}
interface Spec {
  valeur: number | null;
  unite: string;
  statut: Statut;
  sources: string[];
  note?: string;
  libelle: string;
}
const REP = new Map((appareil.reperes as RepereContenu[]).map((r) => [r.id, r]));
const SPECS = appareil.specs as unknown as Record<string, Spec>;
const SRC = new Map((registre.sources as { id: string; titre: string; editeur?: string; url?: string }[]).map((s) => [s.id, s]));
const sources = (ids: string[]): SourceRef[] => ids.map((i) => SRC.get(i)).filter(Boolean).map((s) => ({ titre: s!.titre, editeur: s!.editeur, url: s!.url }));
/** Le statut d'un repère suit sa meilleure source : État > constructeur > le reste. */
const statutDe = (ids: string[]): Statut => (ids.some((i) => i.startsWith('hg-aae') || i.startsWith('hg-sirpa')) ? 'officiel' : ids.some((i) => i.startsWith('hg-dassault')) ? 'constructeur' : 'secondaire');
const NOMS_REP: Record<string, string> = { reservoir: 'Points d’emport' };
const nomRep = (id: string) => NOMS_REP[id] ?? REP.get(id)?.nom ?? id;
/** « [[terme|libellé]] » → libellé souligné : le glossaire de l'appli s'y branchera. */
function Riche({ t }: { t: string }) {
  const parts = t.split(/(\[\[[^\]]+\]\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/);
        return m ? (
          <span key={i} className="terme" title={m[1]}>
            {m[2] ?? m[1]}
          </span>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </>
  );
}
const fmt = (v: number, u: string) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${u}`;

/* ---------- Écran ---------- */
type Mode = 'decouvrir' | 'entrainer';

export function Hangar() {
  const [mode, setMode] = useState<Mode>('decouvrir');
  const [vueId, setVueId] = useState<VuePlan['id']>('profil');
  const [sel, setSel] = useState<string | null>(null);
  const [tous, setTous] = useState(false);
  const [famille, setFamille] = useState<Famille | null>(null);
  const [cotes, setCotes] = useState(true);
  const vue = VUES.find((v) => v.id === vueId)!;

  const visibles = vue.points.filter((p) => (famille ? p.famille === famille : tous || p.essentiel));
  const pt = sel ? vue.points.find((p) => p.id === sel) : undefined;

  const changerVue = (v: VuePlan['id']) => {
    if (v === vueId) return;
    setVueId(v);
    signal('projeter');
    // si le repère existe dans l'autre vue, la caméra le garde
    if (sel && !VUES.find((x) => x.id === v)!.points.some((p) => p.id === sel)) setSel(null);
  };

  // Visite guidée : flèches gauche/droite d'un repère visible à l'autre ; Échap pour la vue d'ensemble.
  useEffect(() => {
    if (mode !== 'decouvrir') return;
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === 'Escape') setSel(null);
      if (e.key === '1' || e.key === '2' || e.key === '3') changerVue(VUES[Number(e.key) - 1].id);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const i = visibles.findIndex((p) => p.id === sel);
        const n = visibles[(i + (e.key === 'ArrowRight' ? 1 : -1) + visibles.length) % visibles.length];
        if (n) {
          setSel(n.id);
          signal('lock');
        }
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div className="hg">
      <div className="hg-top">
        <div className="hg-id">
          <span className="cap accent">Avion de combat biplace · Dassault Aviation</span>
          <h2 className="serif hg-nom">Rafale B</h2>
        </div>
        <div className="seg mini hg-mode" role="tablist" aria-label="Mode" style={{ ['--n' as string]: 2 }}>
          {(
            [
              ['decouvrir', 'Découvrir'],
              ['entrainer', 'S’entraîner'],
            ] as const
          ).map(([m, l]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => (setMode(m), setSel(null), signal('projeter'))}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {mode === 'decouvrir' ? (
        <div className="hg-grid">
          <section className="hg-planche">
            <div className="hg-bar">
              <div className="hg-vues" role="tablist" aria-label="Vue">
                {VUES.map((v, i) => (
                  <button key={v.id} type="button" role="tab" aria-selected={v.id === vueId} className={`hg-vue${v.id === vueId ? ' on' : ''}`} onClick={() => changerVue(v.id)}>
                    <span className="mono">{i + 1}</span> {v.titre}
                  </button>
                ))}
              </div>
              <div className="hg-tools">
                <button type="button" className={`chip${cotes ? ' on' : ''}`} aria-pressed={cotes} onClick={() => setCotes((c) => !c)}>
                  Cotes
                </button>
                <button type="button" className={`chip${tous ? ' on' : ''}`} aria-pressed={tous} onClick={() => (setTous((t) => !t), setFamille(null))}>
                  {tous ? 'Tous les repères' : 'L’essentiel'}
                </button>
              </div>
            </div>
            <Scene vue={vue} points={visibles} sel={pt ?? null} onSel={(id) => (setSel(id), signal('lock'))} cotes={cotes && !pt} />
            <div className="hg-familles" role="group" aria-label="Familles de repères">
              {FAMILLES.filter((f) => vue.points.some((p) => p.famille === f.id)).map((f) => (
                <button key={f.id} type="button" className={`chip${famille === f.id ? ' on' : ''}`} aria-pressed={famille === f.id} onClick={() => (setFamille((x) => (x === f.id ? null : f.id)), setSel(null))}>
                  {f.label}
                </button>
              ))}
              <span className="mono faint hg-hint">Touche un repère · ← → pour la visite · 1 2 3 pour la vue · Échap</span>
            </div>
          </section>

          <aside className="hg-side">
            {pt ? (
              <FicheRepere
                id={pt.id}
                key={pt.id}
                rang={visibles.findIndex((p) => p.id === pt.id) + 1}
                total={visibles.length}
                fermer={() => setSel(null)}
                suivant={(d) => {
                  const i = visibles.findIndex((p) => p.id === pt.id);
                  setSel(visibles[(i + d + visibles.length) % visibles.length].id);
                  signal('lock');
                }}
              />
            ) : (
              <FicheExpress />
            )}
          </aside>

          <section className="hg-photos">
            <span className="cap faint">Photothèque · plein cadre, jamais détouré</span>
            <div className="hg-photo-grid">
              {PHOTOS.map((p) => (
                <figure key={p.src} className="hg-photo">
                  <img src={p.src} alt={p.legende} loading="lazy" />
                  <figcaption>
                    <span>{p.legende}</span>
                    <span className="hg-photo-links">
                      {p.reperes.map((r) => (
                        <button
                          key={r}
                          type="button"
                          className="chip"
                          onClick={() => {
                            const v = VUES.find((x) => x.id === vueId)!.points.some((q) => q.id === r) ? vueId : VUES.find((x) => x.points.some((q) => q.id === r))!.id;
                            setVueId(v);
                            setTous(true);
                            setFamille(null);
                            setSel(r);
                            signal('lock');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          {nomRep(r)}
                        </button>
                      ))}
                    </span>
                    <a className="mono faint small" href={p.url} target="_blank" rel="noreferrer">
                      {p.credit}
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className="small faint">
              Plan : « Dassault Rafale 3-view line drawing », Kaboldy, Wikimedia Commons, CC BY-SA 3.0 ; recadré en trois vues et recoloré. Échelle contrôlée sur la longueur de la fiche (15,30 m).
            </p>
          </section>
        </div>
      ) : (
        <Entrainer />
      )}
    </div>
  );
}

/* ---------- La scène : plan, repères, cotes, caméra ---------- */
function Scene({ vue, points, sel, onSel, cotes, onTap, cible, children }: { vue: VuePlan; points: Pt[]; sel: Pt | null; onSel?: (id: string) => void; cotes: boolean; onTap?: (x: number, y: number) => void; cible?: Pt | null; children?: React.ReactNode }) {
  // Caméra : pousse vers le repère choisi. Le zoom dépend de la taille du plan à l'écran.
  const s = sel ? (vue.id === 'face' ? 2.4 : 2.2) : 1;
  const cx = sel ? sel.x : 0.5;
  const cy = sel ? sel.y : 0.5;
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="hg-frame" style={{ ['--ar' as string]: `${vue.w} / ${vue.h}`, ['--arn' as string]: (vue.w / vue.h).toFixed(3) }}>
    <div
      ref={ref}
      className={`hg-stage${sel ? ' zoom' : ''}${onTap ? ' tap' : ''}`}
      style={{ width: `min(92cqw, calc(86cqh * ${(vue.w / vue.h).toFixed(4)}))`, aspectRatio: `${vue.w} / ${vue.h}` }}
      onClick={(e) => {
        if (!onTap) return;
        const r = ref.current!.getBoundingClientRect();
        onTap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
    >
      <div className="hg-cam" style={{ transform: `scale(${s}) translate(${(0.5 - cx) * 100}%, ${(0.5 - cy) * 100}%)`, ['--s' as string]: s }}>
        <div key={vue.id} className="hg-trait" style={{ maskImage: `url(${vue.image})`, WebkitMaskImage: `url(${vue.image})` }} role="img" aria-label={`Rafale B, vue de ${vue.titre.toLowerCase()}`} />
        <span key={`scan-${vue.id}`} className="hg-scan" aria-hidden="true" />
        {cotes && (
          <svg className="hg-cotes" viewBox={`0 0 ${vue.w} ${vue.h}`} preserveAspectRatio="none" aria-hidden="true">
            {vue.cotes.map((c) => (
              <CoteSvg key={`${vue.id}-${c.spec}`} c={c} vue={vue} />
            ))}
          </svg>
        )}
        {cotes &&
          vue.cotes.map((c) => {
            const sp = SPECS[c.spec];
            return (
              <span
                key={`l-${vue.id}-${c.spec}`}
                className={`hg-cote-l mono ${c.cote}`}
                style={{ left: `${((c.x1 + c.x2) / 2) * 100}%`, top: `${((c.y1 + c.y2) / 2) * 100}%` }}
                title={`${sp.libelle} · ${sp.statut}${sp.note ? ' · ' + sp.note : ''}`}
              >
                {sp.libelle} {fmt(sp.valeur!, sp.unite)}
                <i className={`src-dot src-${sp.statut}`} />
              </span>
            );
          })}
        {points.map((p, i) => (
          <button
            key={`${vue.id}-${p.id}`}
            type="button"
            className={`hg-pt fam-${p.famille}${sel?.id === p.id ? ' on' : ''}${sel && sel.id !== p.id ? ' dim' : ''}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, animationDelay: `${280 + i * 60}ms` }}
            onClick={(e) => {
              e.stopPropagation();
              onSel?.(p.id);
            }}
            aria-label={nomRep(p.id)}
          >
            <span className="mono">{i + 1}</span>
            <span className="hg-pt-l">{nomRep(p.id)}</span>
          </button>
        ))}
        {cible && <span className="hg-cible" style={{ left: `${cible.x * 100}%`, top: `${cible.y * 100}%` }} aria-hidden="true" />}
        {children}
      </div>
    </div>
      <div className="hg-cartouche mono" aria-hidden="true">
        <span>RAFALE B</span>
        <span>VUE {vue.titre.toUpperCase()}</span>
        <span>{sel ? `REPÈRE · ${nomRep(sel.id).toUpperCase()}` : 'ENSEMBLE'}</span>
        <span>PLAN KABOLDY · CC BY-SA 3.0</span>
      </div>
    </div>
  );
}

function CoteSvg({ c, vue }: { c: Cote; vue: VuePlan }) {
  const X = (x: number) => x * vue.w;
  const Y = (y: number) => y * vue.h;
  const a = 9;
  const h = c.cote === 'h';
  const x1 = X(c.x1),
    y1 = Y(c.y1),
    x2 = X(c.x2),
    y2 = Y(c.y2);
  const len = Math.hypot(x2 - x1, y2 - y1);
  return (
    <g className="hg-cote">
      {/* lignes de rappel */}
      {h ? (
        <>
          <line x1={x1} y1={y1 - 18} x2={x1} y2={y1 + 8} />
          <line x1={x2} y1={y2 - 18} x2={x2} y2={y2 + 8} />
        </>
      ) : (
        <>
          <line x1={x1 - 18} y1={y1} x2={x1 + 8} y2={y1} />
          <line x1={x2 - 18} y1={y2} x2={x2 + 8} y2={y2} />
        </>
      )}
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="tracer" style={{ ['--len' as string]: len.toFixed(0) }} />
      {h ? (
        <path d={`M${x1 + a} ${y1 - a / 2} L${x1} ${y1} L${x1 + a} ${y1 + a / 2} M${x2 - a} ${y2 - a / 2} L${x2} ${y2} L${x2 - a} ${y2 + a / 2}`} />
      ) : (
        <path d={`M${x1 - a / 2} ${y1 + a} L${x1} ${y1} L${x1 + a / 2} ${y1 + a} M${x2 - a / 2} ${y2 - a} L${x2} ${y2} L${x2 + a / 2} ${y2 - a}`} />
      )}
    </g>
  );
}

/* ---------- Fiches ---------- */
function FicheRepere({ id, rang, total, fermer, suivant }: { id: string; rang: number; total: number; fermer: () => void; suivant: (d: number) => void }) {
  const r = REP.get(id);
  if (!r) return null;
  const extra = id === 'reservoir' ? SPECS.pointsEmport : null;
  const photos = PHOTOS.filter((p) => p.reperes.includes(id));
  return (
    <HoloPanel kicker={`Repère ${rang} / ${total}`} title={nomRep(id)} from="right">
      <p className="hg-court">{r.court}</p>
      <p>
        <Riche t={r.explication} />
      </p>
      {extra && (
        <p className="mono small">
          {extra.libelle} : {fmt(extra.valeur!, '')}
          {extra.note ? ` · ${extra.note}` : ''}
        </p>
      )}
      {photos.length > 0 && (
        <div className="hg-mini">
          {photos.map((p) => (
            <img key={p.src} src={p.src} alt="" title={p.legende} />
          ))}
        </div>
      )}
      <SourceTag statut={statutDe(r.sources)} sources={sources(r.sources)} date={appareil.verifie.date} />
      <div className="row-actions">
        <button type="button" className="btn ghost" onClick={() => suivant(-1)} aria-label="Repère précédent">
          ←
        </button>
        <button type="button" className="btn" onClick={() => suivant(1)}>
          Repère suivant →
        </button>
        <button type="button" className="btn ghost" onClick={fermer}>
          Vue d’ensemble
        </button>
      </div>
    </HoloPanel>
  );
}

const EXPRESS: string[] = ['longueur', 'envergure', 'hauteur', 'masseMax', 'machMax', 'pousseePC'];
function FicheExpress() {
  const [note, setNote] = useState<string | null>(null);
  return (
    <HoloPanel kicker="Fiche express" title="Ce qu’il faut savoir dire" from="right">
      <dl className="hg-specs">
        {EXPRESS.map((k) => {
          const s = SPECS[k];
          return (
            <div key={k} className="hg-spec">
              <dt className="cap faint">{s.libelle}</dt>
              <dd className="mono">
                {s.unite === 'Mach' ? `Mach ${s.valeur!.toLocaleString('fr-FR')}` : fmt(s.valeur!, s.unite)}
                <i className={`src-dot src-${s.statut}`} title={s.statut} />
                {s.note && (
                  <button type="button" className={`hg-ecart${note === k ? ' on' : ''}`} aria-expanded={note === k} aria-label="Lire la note" onClick={() => setNote(note === k ? null : k)}>
                    note
                  </button>
                )}
              </dd>
            </div>
          );
        })}
        {note && SPECS[note]?.note && <p className="hg-note-l small">{SPECS[note].note}</p>}
      </dl>
      <SourceTag statut="constructeur" sources={sources(['hg-aae-rafale-f4', 'hg-dassault-rafale-carac'])} date={appareil.verifie.date} methode="une pastille par chiffre : sa couleur donne son statut, le survol donne la note" />
    </HoloPanel>
  );
}

/* ---------- S'entraîner : retrouver un repère sur le plan ---------- */
interface QPt {
  vue: VuePlan;
  pt: Pt;
}
const N_Q = 6;
const TOL = 0.06; // rayon accepté, en fraction de la largeur de la vue
function tirerQuestions(): QPt[] {
  const toutes = VUES.flatMap((v) => v.points.map((pt) => ({ vue: v, pt })));
  const m = toutes.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const vus = new Set<string>();
  const out: QPt[] = [];
  for (const q of m) {
    if (vus.has(q.pt.id)) continue;
    vus.add(q.pt.id);
    out.push(q);
    if (out.length === N_Q) break;
  }
  return out;
}

function Entrainer() {
  const [qs, setQs] = useState<QPt[]>(tirerQuestions);
  const [i, setI] = useState(0);
  const [tap, setTap] = useState<{ x: number; y: number } | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ issue: Issue; conf: Confiance }[]>([]);
  const [fini, setFini] = useState(false);
  const q = qs[i];
  const ecart = useMemo(() => {
    if (!tap) return 0;
    const k = q.vue.h / q.vue.w; // distances mesurées en largeur de vue
    return Math.hypot(tap.x - q.pt.x, (tap.y - q.pt.y) * k);
  }, [tap, q]);
  const issue: Issue = ecart <= TOL ? 'juste' : ecart <= 2 * TOL ? 'proche' : 'faux';
  const verdict = conf !== null;

  if (fini)
    return (
      <div className="hg-train">
        <Bilan
          res={res}
          titre="Repères du Rafale B : 6 pointages"
          rejouer={() => {
            setQs(tirerQuestions());
            setI(0);
            setTap(null);
            setConf(null);
            setRes([]);
            setFini(false);
          }}
        />
      </div>
    );

  const r = REP.get(q.pt.id)!;
  return (
    <div className="hg-grid hg-train">
      <section className="hg-planche">
        <div className="hg-bar">
          <span className="cap accent">
            Pointage {i + 1} / {N_Q} · vue {q.vue.titre.toLowerCase()}
          </span>
        </div>
        <Scene vue={q.vue} points={verdict ? [q.pt] : []} sel={null} cotes={false} onTap={verdict ? undefined : (x, y) => (setTap({ x, y }), signal('tick'))} cible={null}>
          {tap && <span className={`hg-tap${verdict ? ` ${issue}` : ''}`} style={{ left: `${tap.x * 100}%`, top: `${tap.y * 100}%` }} aria-hidden="true" />}
          {verdict && <span className="hg-tol" style={{ left: `${q.pt.x * 100}%`, top: `${q.pt.y * 100}%`, width: `${TOL * 200}%` }} aria-hidden="true" />}
        </Scene>
      </section>
      <aside className="hg-side">
        <HoloPanel kicker="Trouve-le sur le plan" title={nomRep(q.pt.id)} from="right" playKey={i}>
          <p className="muted">{tap ? 'Ton pointage est posé. Ta confiance, puis la correction.' : 'Touche l’endroit exact sur le plan. Pas de repère affiché : c’est à toi.'}</p>
          {tap && !verdict && (
            <ConfidencePicker
              value={conf}
              onChange={(c) => {
                setConf(c);
                setRes((x) => [...x, { issue, conf: c }]);
                signal(issue === 'juste' ? 'juste' : issue === 'proche' ? 'lock' : 'faux');
              }}
            />
          )}
          {verdict && (
            <Verdict
              issue={issue}
              playKey={i}
              attendu={nomRep(q.pt.id)}
              ecart={`Écart : ${(Math.round((ecart / TOL) * 10) / 10).toLocaleString('fr-FR')} fois la tolérance (cercle en pointillés)`}
              pourquoi={
                <>
                  {r.court} <Riche t={r.explication} />
                </>
              }
              source={<SourceTag statut={statutDe(r.sources)} sources={sources(r.sources)} />}
              actions={
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (i + 1 >= N_Q) setFini(true);
                    else {
                      setI(i + 1);
                      setTap(null);
                      setConf(null);
                    }
                  }}
                >
                  {i + 1 < N_Q ? 'Pointage suivant' : 'Débriefing'}
                </button>
              }
            />
          )}
        </HoloPanel>
      </aside>
    </div>
  );
}
