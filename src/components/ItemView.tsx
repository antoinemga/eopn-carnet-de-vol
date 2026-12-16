// Rendu d'un item de banque (content/), pour les 12 formats du schéma eopn-contenu/1.
// Une seule tentative est enregistrée par item ; l'explication et le « pourquoi » du leurre choisi suivent toujours.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { REGISTRE, imageUrl } from '../content/registry';
import type { TItem } from '../content/schema';
import type { Confiance } from '../engine/types';
import { BASES } from '../geo/carte-data';
import { distanceNm, KM_PAR_NM } from '../geo/nav';
import { makeRng } from '../lib/rng';
import { ecartKm } from '../gen/carte';
import { Choices } from './Choices';
import { MapView, type Pin } from './MapView';
import { NumberEntry } from './NumberEntry';
import { ConfidencePicker, SourceTag, Verdict, type Statut } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { ouvrirJarvis } from '../jarvis/contexte';
import { bonneReponse } from '../engine/banque';
import { RichText, plain } from './RichText';
import './item.css';

export interface ItemAnswer {
  ok: boolean;
  reponse: string;
  ms: number;
  confiance?: Confiance;
  piege?: string;
  ecart?: number;
  auto?: { coches: number; total: number };
}

interface Props {
  item: TItem;
  seed: number;
  head: ReactNode;
  onAnswer: (a: ItemAnswer) => void;
  onNext: () => void;
  nextLabel: string;
}

type Out = Omit<ItemAnswer, 'ms' | 'confiance'> & { detail?: ReactNode; /** tolérance de l'item : « proche » = écart ≤ 2 × tolérance */ tol?: number };

/** Comparaison tolérante : casse, accents, espaces et apostrophes typographiques ignorés. */
export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const nomBase = (id: string) => {
  const b = BASES.find((x) => x.id === id);
  return b ? `BA ${b.num} ${b.nom}` : id;
};

export function ItemView({ item, seed, head, onAnswer, onNext, nextLabel }: Props) {
  const [out, setOut] = useState<Out | null>(null);
  const [confiance, setConfiance] = useState<Confiance | undefined>();
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const rng = useMemo(() => makeRng(hash(item.id) ^ seed), [item.id, seed]);
  const fil = REGISTRE.fil.get(item.id) ?? '';

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  const finish = (o: Out) => {
    if (out) return;
    setOut(o);
    if (item.format !== 'oral') signal(o.ok ? 'juste' : 'faux');
    const { detail: _detail, tol: _tol, ...rest } = o;
    void _detail;
    void _tol;
    onAnswer({ ...rest, ms: Date.now() - t0.current, ...(confiance ? { confiance } : {}) });
  };

  useEffect(() => {
    if (!out) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [out, onNext]);

  const elapsed = (now - t0.current) / 1000;
  const media = item.media[0];
  const img = media?.image;

  return (
    <div className={`item item-${item.format}`}>
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{item.tempsCible} S CONSEILLÉES</span>
      </div>
      {item.format !== 'oral' && (
        <div className={`timebar${!out && elapsed > item.tempsCible ? ' late' : ''}`}>
          <div style={{ width: `${out ? 0 : Math.max(0, 100 - (elapsed / item.tempsCible) * 100)}%` }} />
        </div>
      )}
      <h2 className="serif run-q">
        <RichText text={item.enonce} mesures={false} />
      </h2>

      {item.format !== 'reperer' && item.media.length > 0 && (
        <div className={`item-media n${item.media.length}`}>
          {item.media.map((m, i) =>
            m.image ? (
              <figure key={i} className={`item-fig${m.silhouette ? ' silhouette' : ''}`}>
                <Cropped src={imageUrl(fil, m.image.fichier)} alt={m.image.alt} crop={m.recadrage} />
                <figcaption className="mono faint">
                  {m.image.auteur} · {m.image.licence}
                </figcaption>
              </figure>
            ) : m.carte ? (
              <div key={i} className="item-map">
                <MapView dots selected={m.carte.bases} route={m.carte.route} />
              </div>
            ) : null,
          )}
        </div>
      )}

      {!out && item.format !== 'oral' && <ConfidencePicker value={confiance ?? null} onChange={setConfiance} />}

      <Body item={item} rng={rng} fil={fil} img={img} out={out} finish={finish} />

      {out && item.format !== 'oral' && (
        <Verdict
          issue={out.ok ? 'juste' : out.tol && out.ecart !== undefined && out.ecart <= 2 * out.tol ? 'proche' : 'faux'}
          attendu={plain(bonneReponse(item))}
          ecart={
            <div className="verdict-detail">
              {confiance === 'sur' && !out.ok && <p className="feedback-text attention">Tu étais sûr : c’est l’erreur à retenir en priorité.</p>}
              {confiance === 'hasard' && out.ok && <p className="feedback-text">Au hasard : il reviendra quand même.</p>}
              {out.detail}
            </div>
          }
          pourquoi={
            <>
              <RichText text={item.explication} />
              {item.attention && (
                <>
                  {' '}
                  <b>Piège : </b>
                  <RichText text={item.attention} />
                </>
              )}
            </>
          }
          source={item.sources.length > 0 ? <SourceLine ids={item.sources} statut={item.verifie?.statut} date={item.verifie?.date} /> : undefined}
          actions={
            <>
              <button type="button" className="btn small" onClick={onNext} autoFocus>
                {nextLabel}
              </button>
              {!out.ok && (
                <button type="button" className="btn ghost small jv-pourquoi" onClick={() => pourquoiJarvis(item, out.reponse)}>
                  Pourquoi ? · JARVIS
                </button>
              )}
            </>
          }
        />
      )}
      {out && item.format === 'oral' && (
        <div className="feedback pop">
          {out.detail}
          <p className="feedback-text">
            <RichText text={item.explication} />
          </p>
          {item.sources.length > 0 && <SourceLine ids={item.sources} statut={item.verifie?.statut} date={item.verifie?.date} />}
          <button type="button" className="btn small" onClick={onNext} autoFocus>
            {nextLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function SourceLine({ ids, statut, date }: { ids: string[]; statut?: string; date?: string }) {
  const sources = ids.flatMap((id) => {
    const r = REGISTRE.sources.get(id);
    return r ? [{ titre: r.titre, editeur: r.editeur, url: r.url ?? null }] : [];
  });
  if (!statut)
    // Sans statut déclaré, on cite sans qualifier : jamais de statut par défaut.
    return (
      <p className="source-line mono">
        {sources.map((r, i) => (
          <span key={r.titre + i}>
            {i > 0 && ' · '}
            {r.url ? (
              <a href={r.url} target="_blank" rel="noreferrer noopener">
                {r.editeur} · {r.titre}
              </a>
            ) : (
              `${r.editeur} · ${r.titre}`
            )}
          </span>
        ))}
      </p>
    );
  return (
    <p className="source-line">
      <SourceTag statut={statut as Statut} sources={sources} date={date} />
    </p>
  );
}

function Cropped({ src, alt, crop }: { src?: string; alt: string; crop?: { x: number; y: number; l: number; h: number } }) {
  if (!src) return <div className="item-noimg mono faint">IMAGE MANQUANTE</div>;
  if (!crop) return <img src={src} alt={alt} draggable={false} />;
  // Le recadrage agrandit la zone voulue dans un cadre de même proportion.
  return (
    <div className="crop" style={{ aspectRatio: `${crop.l} / ${crop.h}` }}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={{ width: `${100 / crop.l}%`, left: `${(-crop.x / crop.l) * 100}%`, top: `${(-crop.y / crop.h) * 100}%` }}
      />
    </div>
  );
}

// ---------- Corps par format ----------

interface BodyProps {
  item: TItem;
  rng: ReturnType<typeof makeRng>;
  fil: string;
  img?: { fichier: string; alt: string; largeur: number; hauteur: number };
  out: Out | null;
  finish: (o: Out) => void;
}

function Body({ item, rng, fil, img, out, finish }: BodyProps) {
  switch (item.format) {
    case 'qcm':
      return <Qcm choix={item.choix} rng={rng} out={out} finish={finish} />;
    case 'multi':
      return <Multi choix={item.choix} rng={rng} out={out} finish={finish} />;
    case 'vrai-faux':
      return <VraiFaux reponse={item.reponse} justification={item.justification} out={out} finish={finish} />;
    case 'nombre':
      return <Nombre reponse={item.reponse} unite={item.unite} tolerance={item.tolerance} out={out} finish={finish} />;
    case 'trous':
      return <Trous texte={item.texte} trous={item.trous} out={out} finish={finish} />;
    case 'erreur':
      return <Erreur segments={item.segments} fautif={item.fautif} correction={item.correction} out={out} finish={finish} />;
    case 'reperer':
      return <Reperer src={img ? imageUrl(fil, img.fichier) : undefined} img={img} cible={item.cible} out={out} finish={finish} />;
    case 'association':
      return <Association paires={item.paires} rng={rng} out={out} finish={finish} />;
    case 'ordre':
      return <Ordre ordre={item.ordre} rng={rng} out={out} finish={finish} />;
    case 'carte':
      return <CarteItem mode={item.mode} base={item.base} tol={item.toleranceKm} rng={rng} out={out} finish={finish} />;
    case 'lecture':
      return <Lecture texte={item.texte} questions={item.questions} rng={rng} out={out} finish={finish} />;
    case 'oral':
      return <Oral item={item} out={out} finish={finish} />;
  }
}

type Choix = { texte: string; juste: boolean; pourquoi?: string; piege?: string };
interface Fin {
  out: Out | null;
  finish: (o: Out) => void;
}

function Pourquoi({ c }: { c?: Choix }) {
  if (!c?.pourquoi) return null;
  return (
    <p className="feedback-text">
      <b>{c.juste ? 'Pourquoi c’est juste : ' : `« ${c.texte} » : `}</b>
      <RichText text={c.pourquoi} />
    </p>
  );
}

function Qcm({ choix, rng, out, finish }: { choix: Choix[]; rng: BodyProps['rng'] } & Fin) {
  const order = useMemo(() => rng.shuffle(choix), [choix, rng]);
  const [chosen, setChosen] = useState<string | null>(null);
  const answer = choix.find((c) => c.juste)!;
  const pick = (t: string) => {
    if (out) return;
    setChosen(t);
    const c = choix.find((x) => x.texte === t)!;
    finish({ ok: c.juste, reponse: t, ...(c.piege ? { piege: c.piege } : {}), detail: <Pourquoi c={c.juste ? answer : c} /> });
  };
  const mono = order.every((c) => c.texte.length <= 18);
  return <Choices choices={order.map((c) => c.texte)} answer={answer.texte} chosen={chosen} onPick={pick} mono={mono} />;
}

function Multi({ choix, rng, out, finish }: { choix: Choix[]; rng: BodyProps['rng'] } & Fin) {
  const order = useMemo(() => rng.shuffle(choix), [choix, rng]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (t: string) => !out && setSel((s) => new Set(s.has(t) ? [...s].filter((x) => x !== t) : [...s, t]));
  const valider = () => {
    const ok = choix.every((c) => c.juste === sel.has(c.texte));
    const wrong = choix.find((c) => !c.juste && sel.has(c.texte));
    finish({ ok, reponse: [...sel].join(' + ') || '—', ...(wrong?.piege ? { piege: wrong.piege } : {}), detail: <>{choix.filter((c) => c.juste !== sel.has(c.texte)).map((c) => <Pourquoi key={c.texte} c={c} />)}</> });
  };
  return (
    <div className="multi">
      <div className="choices">
        {order.map((c) => {
          const st = !out ? (sel.has(c.texte) ? 'picked' : '') : c.juste ? 'ok' : sel.has(c.texte) ? 'bad' : 'off';
          return (
            <button key={c.texte} type="button" aria-pressed={sel.has(c.texte)} className={`choice ${st}`} onClick={() => toggle(c.texte)} disabled={!!out}>
              <span className="choice-key mono">{sel.has(c.texte) ? '■' : '□'}</span>
              <span className="choice-label">{c.texte}</span>
            </button>
          );
        })}
      </div>
      {!out && (
        <button type="button" className="btn" disabled={!sel.size} onClick={valider}>
          Valider ({sel.size})
        </button>
      )}
    </div>
  );
}

function VraiFaux({ reponse, justification, out, finish }: { reponse: boolean; justification: string } & Fin) {
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (t: string) => {
    setChosen(t);
    finish({
      ok: (t === 'Vrai') === reponse,
      reponse: t,
      detail: (
        <p className="feedback-text">
          <b>{reponse ? 'Vrai' : 'Faux'} : </b>
          <RichText text={justification} />
        </p>
      ),
    });
  };
  return <Choices choices={['Vrai', 'Faux']} answer={reponse ? 'Vrai' : 'Faux'} chosen={out ? chosen : null} onPick={pick} mono={false} />;
}

function Nombre({ reponse, unite, tolerance, out, finish }: { reponse: number; unite?: string; tolerance: number } & Fin) {
  const [value, setValue] = useState('');
  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const submit = () => {
    const v = Number(value.replace(/\s/g, '').replace(',', '.'));
    if (!value || Number.isNaN(v)) return;
    const ecart = Math.abs(v - reponse);
    finish({
      ok: ecart <= tolerance + 1e-9,
      reponse: `${fmt(v)}${unite ? ` ${unite}` : ''}`,
      ecart,
      ...(tolerance ? { tol: tolerance } : {}),
      detail: (
        <p className="feedback-text mono">
          Réponse : {fmt(reponse)}
          {unite ? ` ${unite}` : ''}
          {tolerance ? ` (± ${fmt(tolerance)})` : ''}
        </p>
      ),
    });
  };
  return (
    <div className="nombre">
      <NumberEntry value={value} onChange={setValue} onSubmit={submit} disabled={!!out} state={out ? (out.ok ? 'ok' : 'bad') : ''} />
      {unite && <span className="mono muted nombre-u">{unite}</span>}
    </div>
  );
}

function Trous({ texte, trous, out, finish }: { texte: string; trous: { acceptees: string[]; choix?: string[]; piege?: string }[] } & Fin) {
  const [vals, setVals] = useState<string[]>(() => trous.map(() => ''));
  const parts = texte.split(/(\{\{\d+\}\})/g);
  const okAt = (i: number) => trous[i].acceptees.some((a) => norm(a) === norm(vals[i]));
  const valider = () => {
    const ok = trous.every((_, i) => okAt(i));
    const firstBad = trous.findIndex((_, i) => !okAt(i));
    finish({
      ok,
      reponse: vals.join(' / '),
      ...(firstBad >= 0 && trous[firstBad].piege ? { piege: trous[firstBad].piege } : {}),
      detail: !ok ? <p className="feedback-text mono">Attendu : {trous.map((t) => t.acceptees[0]).join(' / ')}</p> : undefined,
    });
  };
  return (
    <div className="trous">
      <p className="trous-text">
        {parts.map((p, k) => {
          const m = p.match(/^\{\{(\d+)\}\}$/);
          if (!m) return <RichText key={k} text={p} mesures={false} />;
          const i = +m[1] - 1;
          const st = out ? (okAt(i) ? ' ok' : ' bad') : '';
          const t = trous[i];
          return t.choix ? (
            <select key={k} className={`trou${st}`} value={vals[i]} disabled={!!out} aria-label={`Trou ${i + 1}`} onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))}>
              <option value="">…</option>
              {t.choix.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <input
              key={k}
              className={`trou${st}`}
              value={vals[i]}
              disabled={!!out}
              aria-label={`Trou ${i + 1}`}
              size={Math.max(6, t.acceptees[0].length + 2)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
              onKeyDown={(e) => e.key === 'Enter' && vals.every(Boolean) && valider()}
            />
          );
        })}
      </p>
      {!out && (
        <button type="button" className="btn" disabled={!vals.every(Boolean)} onClick={valider}>
          Valider
        </button>
      )}
    </div>
  );
}

function Erreur({ segments, fautif, correction, out, finish }: { segments: string[]; fautif: number; correction: string } & Fin) {
  const [chosen, setChosen] = useState<number | null>(null);
  const pick = (i: number) => {
    if (out) return;
    setChosen(i);
    finish({
      ok: i === fautif,
      reponse: segments[i],
      detail: (
        <p className="feedback-text">
          <b>Correction : </b>
          <span className="bad-txt">{segments[fautif]}</span> → <span className="ok-txt">{correction}</span>
        </p>
      ),
    });
  };
  return (
    <p className="erreur">
      {segments.map((s, i) => (
        <button key={i} type="button" className={`seg${out && i === fautif ? ' ok' : ''}${out && i === chosen && i !== fautif ? ' bad' : ''}`} disabled={!!out} onClick={() => pick(i)}>
          {s}
        </button>
      ))}
    </p>
  );
}

function Reperer({ src, img, cible, out, finish }: { src?: string; img?: BodyProps['img']; cible: { x: number; y: number; rayon: number } } & Fin) {
  const [pt, setPt] = useState<{ x: number; y: number } | null>(null);
  const ratio = img ? img.hauteur / img.largeur : 0.5625;
  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    if (out) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPt({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  };
  const valider = () => {
    if (!pt) return;
    const d = Math.hypot(pt.x - cible.x, (pt.y - cible.y) * ratio);
    finish({ ok: d <= cible.rayon, reponse: `à ${Math.round(d * 100)} % de la largeur`, ecart: Math.round(d * 1000) / 1000, tol: cible.rayon });
  };
  return (
    <div className="reperer">
      <div className="reperer-stage" onPointerDown={tap} style={{ aspectRatio: img ? `${img.largeur} / ${img.hauteur}` : undefined }}>
        {src ? <img src={src} alt={img?.alt ?? ''} draggable={false} /> : <div className="item-noimg mono faint">IMAGE MANQUANTE</div>}
        <svg viewBox={`0 0 1 ${ratio}`} preserveAspectRatio="none" aria-hidden="true">
          {out && <ellipse className="rep-ring" cx={cible.x} cy={cible.y * ratio} rx={cible.rayon} ry={cible.rayon} />}
        </svg>
        {pt && <span className="rep-pin mine" style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }} />}
        {out && <span className="rep-pin target" style={{ left: `${cible.x * 100}%`, top: `${cible.y * 100}%` }} />}
      </div>
      {!out && (
        <button type="button" className="btn" disabled={!pt} onClick={valider}>
          {pt ? 'Valider ce point' : 'Touche l’image'}
        </button>
      )}
    </div>
  );
}

function Association({ paires, rng, out, finish }: { paires: [string, string][]; rng: BodyProps['rng'] } & Fin) {
  const right = useMemo(() => rng.shuffle(paires.map((p) => p[1])), [paires, rng]);
  const [links, setLinks] = useState<Record<number, string>>({});
  const [left, setLeft] = useState<number | null>(null);
  const pickRight = (r: string) => {
    if (out || left === null) return;
    setLinks((l) => {
      const n = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== r));
      return { ...n, [left]: r };
    });
    setLeft(null);
  };
  const done = Object.keys(links).length === paires.length;
  const valider = () => {
    const bad = paires.filter((p, i) => links[i] !== p[1]);
    finish({
      ok: bad.length === 0,
      reponse: `${paires.length - bad.length}/${paires.length} paires`,
      detail: bad.length ? <ul className="feedback-text assoc-fix">{bad.map((p) => <li key={p[0]}>{p[0]} → <b>{p[1]}</b></li>)}</ul> : undefined,
    });
  };
  return (
    <div className="assoc">
      <div className="assoc-col">
        {paires.map((p, i) => (
          <button key={p[0]} type="button" className={`assoc-b${left === i ? ' on' : ''}${out ? (links[i] === p[1] ? ' ok' : ' bad') : links[i] ? ' linked' : ''}`} disabled={!!out} onClick={() => setLeft(i)}>
            <span>{p[0]}</span>
            {links[i] && <span className="mono assoc-to">→ {links[i]}</span>}
          </button>
        ))}
      </div>
      <div className="assoc-col">
        {right.map((r) => (
          <button key={r} type="button" className={`assoc-b${Object.values(links).includes(r) ? ' used' : ''}`} disabled={!!out || left === null} onClick={() => pickRight(r)}>
            {r}
          </button>
        ))}
      </div>
      {!out && (
        <button type="button" className="btn assoc-ok" disabled={!done} onClick={valider}>
          {left === null ? (done ? 'Valider' : 'Touche un élément à gauche') : 'Puis son partenaire à droite'}
        </button>
      )}
    </div>
  );
}

function Ordre({ ordre, rng, out, finish }: { ordre: string[]; rng: BodyProps['rng'] } & Fin) {
  const pool = useMemo(() => {
    let s = rng.shuffle(ordre);
    if (s.every((x, i) => x === ordre[i])) s = [...s.slice(1), s[0]];
    return s;
  }, [ordre, rng]);
  const [seq, setSeq] = useState<string[]>([]);
  const add = (x: string) => !out && !seq.includes(x) && setSeq((s) => [...s, x]);
  const valider = () => {
    const ok = seq.every((x, i) => x === ordre[i]);
    finish({ ok, reponse: seq.join(' › '), detail: !ok ? <p className="feedback-text">Ordre attendu : {ordre.join(' › ')}</p> : undefined });
  };
  return (
    <div className="ordre">
      <ol className="ordre-seq">
        {ordre.map((_, i) => (
          <li key={i} className={out ? (seq[i] === ordre[i] ? 'ok' : 'bad') : ''}>
            <span className="mono faint">{i + 1}</span>
            {seq[i] ? (
              <button type="button" className="ordre-x" disabled={!!out} onClick={() => setSeq((s) => s.slice(0, i))} aria-label={`Retirer à partir de ${seq[i]}`}>
                {seq[i]}
              </button>
            ) : (
              <span className="faint">…</span>
            )}
          </li>
        ))}
      </ol>
      {!out && (
        <div className="ordre-pool">
          {pool.map((x) => (
            <button key={x} type="button" className="preset" disabled={seq.includes(x)} onClick={() => add(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {!out && (
        <button type="button" className="btn" disabled={seq.length !== ordre.length} onClick={valider}>
          Valider l’ordre
        </button>
      )}
    </div>
  );
}

function CarteItem({ mode, base, tol, rng, out, finish }: { mode: 'placer' | 'retrouver'; base: string; tol: number; rng: BodyProps['rng'] } & Fin) {
  const target = BASES.find((b) => b.id === base)!;
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const choices = useMemo(() => {
    const near = BASES.filter((b) => b.id !== base)
      .sort((p, q) => distanceNm(target, p) - distanceNm(target, q))
      .slice(0, 3);
    return rng.shuffle([target, ...near].map((b) => nomBase(b.id)));
  }, [base, rng, target]);
  if (mode === 'retrouver') {
    return (
      <div className="carte-item">
        <MapView dots highlight={base} />
        <Choices
          choices={choices}
          answer={nomBase(base)}
          chosen={out ? chosen : null}
          mono={false}
          onPick={(c) => {
            setChosen(c);
            finish({ ok: c === nomBase(base), reponse: c });
          }}
        />
      </div>
    );
  }
  const pins: Pin[] = [];
  if (pin) pins.push({ ...pin, kind: 'mine' });
  if (out) pins.push({ x: target.x, y: target.y, kind: 'target' });
  return (
    <div className="carte-item">
      <MapView dots={false} highlight={out ? base : undefined} labels={!!out} pins={pins} ring={out ? { x: target.x, y: target.y, r: tol } : undefined} onTap={out ? undefined : (x, y) => setPin({ x, y })} />
      {!out && (
        <button
          type="button"
          className="btn"
          disabled={!pin}
          onClick={() => {
            if (!pin) return;
            const e = ecartKm(target, pin.x, pin.y);
            finish({ ok: e <= tol, reponse: `à ${Math.round(e)} km`, ecart: Math.round(e), tol, detail: <p className="feedback-text mono">Écart : {Math.round(e)} km ({Math.round(e / KM_PAR_NM)} NM), tolérance {tol} km.</p> });
          }}
        >
          {pin ? 'Valider ce point' : 'Touche la carte'}
        </button>
      )}
    </div>
  );
}

type SousQ = { format: 'qcm'; enonce: string; choix: Choix[]; explication: string } | { format: 'vrai-faux'; enonce: string; reponse: boolean; explication: string };

function Lecture({ texte, questions, rng, out, finish }: { texte: string; questions: SousQ[]; rng: BodyProps['rng'] } & Fin) {
  const [k, setK] = useState(0);
  const [res, setRes] = useState<boolean[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const q = questions[k];
  const opts = useMemo(() => (q.format === 'qcm' ? rng.shuffle(q.choix.map((c) => c.texte)) : ['Vrai', 'Faux']), [q, rng]);
  const answer = q.format === 'qcm' ? q.choix.find((c) => c.juste)!.texte : q.reponse ? 'Vrai' : 'Faux';
  const pick = (c: string) => {
    if (chosen) return;
    setChosen(c);
    setRes((r) => [...r, c === answer]);
  };
  const suivant = () => {
    const all = [...res];
    if (k + 1 < questions.length) {
      setK(k + 1);
      setChosen(null);
    } else {
      const n = all.filter(Boolean).length;
      finish({ ok: n === questions.length, reponse: `${n}/${questions.length}` });
    }
  };
  return (
    <div className="lecture">
      <div className="lecture-text panel">
        <RichText text={texte} mesures={false} />
      </div>
      {!out && (
        <div className="lecture-q">
          <span className="mono muted">
            QUESTION {k + 1}/{questions.length}
          </span>
          <p className="lecture-enonce">
            <RichText text={q.enonce} mesures={false} />
          </p>
          <Choices choices={opts} answer={answer} chosen={chosen} onPick={pick} mono={false} />
          {chosen && (
            <div className="feedback">
              <p className="feedback-text">
                <RichText text={q.explication} />
              </p>
              <button type="button" className="btn small" onClick={suivant}>
                {k + 1 < questions.length ? 'Question suivante' : 'Terminer le texte'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Enregistre au micro pendant que `actif` est vrai ; l'audio reste en mémoire sur l'appareil, rien n'est stocké ni envoyé. */
export function useEnregistreur(actif: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!actif) return;
    let rec: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    let annule = false;
    const chunks: Blob[] = [];
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErr('Enregistrement non pris en charge par ce navigateur.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        stream = s;
        if (annule) return s.getTracks().forEach((t) => t.stop());
        rec = new MediaRecorder(s);
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          s.getTracks().forEach((t) => t.stop());
          if (chunks.length) setUrl(URL.createObjectURL(new Blob(chunks, { type: rec?.mimeType || 'audio/webm' })));
        };
        rec.start();
      })
      .catch(() => setErr('Micro refusé ou indisponible : réponds quand même à voix haute.'));
    return () => {
      annule = true;
      if (rec && rec.state !== 'inactive') rec.stop();
      else stream?.getTracks().forEach((t) => t.stop());
    };
  }, [actif]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return { url, err };
}

const MICRO_KEY = 'eopn.oral.micro';

function Oral({ item, out, finish }: { item: Extract<TItem, { format: 'oral' }> } & Fin) {
  const [phase, setPhase] = useState<'pret' | 'prep' | 'parole' | 'grille'>('pret');
  const [micro, setMicro] = useState(() => {
    try {
      return localStorage.getItem(MICRO_KEY) === '1';
    } catch {
      return false;
    }
  });
  const enr = useEnregistreur(micro && phase === 'parole');
  const toggleMicro = () => {
    const v = !micro;
    setMicro(v);
    try {
      localStorage.setItem(MICRO_KEY, v ? '1' : '0');
    } catch {
      /* stockage indisponible : réglage gardé pour la séance */
    }
  };
  const [t, setT] = useState(0);
  const [checks, setChecks] = useState<Set<string>>(new Set());
  const start = useRef(0);

  useEffect(() => {
    if (phase !== 'prep' && phase !== 'parole') return;
    const total = phase === 'prep' ? item.preparationS : item.paroleS;
    start.current = Date.now();
    setT(total);
    const iv = setInterval(() => {
      const left = Math.max(0, total - Math.floor((Date.now() - start.current) / 1000));
      setT(left);
      if (left === 0) {
        clearInterval(iv);
        setPhase(phase === 'prep' ? 'parole' : 'grille');
      }
    }, 250);
    return () => clearInterval(iv);
  }, [phase, item.preparationS, item.paroleS]);

  const all = [...item.criteres.map((c) => `c:${c}`), ...item.attendus.map((a) => `a:${a}`)];
  const valider = () => {
    const coches = checks.size;
    finish({ ok: coches / all.length >= 0.6, reponse: `${coches}/${all.length} coché${coches > 1 ? 's' : ''}`, auto: { coches, total: all.length } });
  };
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const tog = (k: string) => !out && setChecks((s) => new Set(s.has(k) ? [...s].filter((x) => x !== k) : [...s, k]));

  if (phase === 'pret')
    return (
      <div className="oral">
        <p className="feedback-text">
          {item.preparationS ? `${item.preparationS} s de préparation, ` : ''}puis {mmss(item.paroleS)} pour répondre à voix haute, debout, comme devant le jury. Ensuite, tu
          t’évalues honnêtement sur la grille.
        </p>
        <label className="oral-check oral-micro">
          <input type="checkbox" checked={micro} onChange={toggleMicro} />
          <span>M’enregistrer pour me réécouter (l’audio reste sur cet appareil et disparaît après la question)</span>
        </label>
        <button type="button" className="btn" onClick={() => setPhase(item.preparationS ? 'prep' : 'parole')}>
          {item.preparationS ? 'Commencer la préparation' : 'Prendre la parole'}
        </button>
      </div>
    );
  if (phase === 'prep' || phase === 'parole')
    return (
      <div className="oral">
        <span className="mono accent">{phase === 'prep' ? 'PRÉPARATION' : 'À TOI, À VOIX HAUTE'}</span>
        <span className="serif oral-clock">{mmss(t)}</span>
        {phase === 'parole' && micro && (enr.err ? <span className="mono muted">{enr.err}</span> : <span className="mono oral-rec">● ENREGISTREMENT</span>)}
        <button type="button" className="btn ghost small" onClick={() => setPhase(phase === 'prep' ? 'parole' : 'grille')}>
          {phase === 'prep' ? 'Je suis prêt' : 'J’ai terminé'}
        </button>
      </div>
    );
  return (
    <div className="oral">
      {enr.url && (
        <div className="oral-ecoute">
          <span className="mono accent">RÉÉCOUTE-TOI AVANT DE COCHER</span>
          <audio controls src={enr.url} />
        </div>
      )}
      <span className="mono muted">CE QUE TU AS VRAIMENT FAIT</span>
      <div className="oral-grid">
        {item.criteres.map((c) => (
          <label key={c} className="oral-check">
            <input type="checkbox" checked={checks.has(`c:${c}`)} onChange={() => tog(`c:${c}`)} disabled={!!out} />
            <span>{c}</span>
          </label>
        ))}
      </div>
      <span className="mono muted">CE QUE LE JURY ATTEND, AS-TU DIT…</span>
      <div className="oral-grid">
        {item.attendus.map((a) => (
          <label key={a} className="oral-check">
            <input type="checkbox" checked={checks.has(`a:${a}`)} onChange={() => tog(`a:${a}`)} disabled={!!out} />
            <span>{plain(a)}</span>
          </label>
        ))}
      </div>
      {!out && (
        <button type="button" className="btn" onClick={valider}>
          Enregistrer mon auto-évaluation
        </button>
      )}
    </div>
  );
}

/** « Pourquoi ? » : JARVIS reçoit l'énoncé, ta réponse, la bonne réponse, l'explication et les sources de l'item. */
function pourquoiJarvis(item: TItem, reponse: string) {
  const attendu = plain(bonneReponse(item));
  const enonce = 'enonce' in item && typeof item.enonce === 'string' ? plain(item.enonce) : '';
  const faits = [
    enonce && `Énoncé : ${enonce}`,
    `Ma réponse : ${reponse || '—'}`,
    `Bonne réponse : ${attendu}`,
    item.explication && `Explication de l’appli : ${plain(item.explication)}`,
    item.attention && `Piège signalé : ${plain(item.attention)}`,
    item.sources.length ? `Sources de l’item : ${item.sources.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  ouvrirJarvis({
    question: `Pourquoi ma réponse « ${reponse || '—'} » est fausse alors que la bonne est « ${attendu} » ? Explique l’erreur de raisonnement et donne-moi un moyen de ne plus la refaire.`,
    contexte: { sujet: `la correction d’une question${enonce ? ` : « ${enonce.slice(0, 90)}${enonce.length > 90 ? '…' : ''} »` : ''}`, faits },
    envoyer: true,
  });
}
