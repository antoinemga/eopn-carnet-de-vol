// Lecteur de leçon (mode Découvrir) : une étape à la fois, on avance quand on a compris.
// Les questions « predis » engagent avant l'explication ; les « check » sont notés comme en entraînement.

import { brut, useContexteJarvis } from '../jarvis/contexte';
import { useEffect, useState } from 'react';
import { marquer } from '../engine/decouverte';
import { REGISTRE, imageUrl } from '../content/registry';
import type { TEtape, TLecon } from '../content/schema';
import { useCarnet } from '../engine/carnet';
import { Panel } from '../instruments/Panel';
import { Icon, ICON_PATHS } from '../shell/icons';
import { Stepper } from '../../design/stark/components';
import { ItemView, SourceLine } from './ItemView';
import { MapView } from './MapView';
import { BarrageEssai, CodageEssai } from './widgets/Essais';
import { EntreeAir } from './widgets/EntreeAir';
import { Helico } from './widgets/Helico';
import { OrgaDecouvrir, OrgaReconstituer } from './escadrons/Organigramme';
import { FrisePlacer } from './escadrons/Frise';
import { Insignes } from './escadrons/Insignes';
import { newSeed } from '../lib/rng';
import type { TUnite } from '../content/schema';
import './escadrons/escadrons.css';

function OrgaWidget({ params }: { params: { mode?: string; escadre?: string; filtre?: { type?: string } } }) {
  const { record } = useCarnet();
  const [seed] = useState(newSeed);
  if (params.mode === 'reconstituer') {
    const t = params.filtre?.type as TUnite['type'] | undefined;
    return (
      <OrgaReconstituer
        types={t ? [t] : ['chasse']}
        seed={seed}
        onFini={(r) =>
          record({ module: 'banque', skill: 'esc-ordre-de-bataille', itemKey: `esc-organigramme:${t ?? 'chasse'}:${seed}`, eopn: ['EOPN-020'], format: 'association', echelon: r.aide ? 1 : 3, seed, reponse: `${r.justes}/${r.total}${r.aide ? ' avec numéros' : ''}`, resultat: r.justes === r.total ? 'juste' : 'faux', tempsMs: r.ms, revision: false, confiance: r.confiance, ecart: r.total - r.justes })
        }
      />
    );
  }
  return <OrgaDecouvrir seule={params.escadre} />;
}

function FriseWidget({ depuis }: { depuis: string }) {
  const { record } = useCarnet();
  const [seed] = useState(newSeed);
  return (
    <FrisePlacer
      depuis={depuis}
      seed={seed}
      onFini={(r) =>
        record({ module: 'banque', skill: 'esc-actualite', itemKey: `esc-frise:${depuis.slice(0, 4)}:${seed}`, eopn: ['EOPN-020', 'EOPN-017'], format: 'ordre', echelon: 3, seed, reponse: `${r.justes}/${r.total} · écart moyen ${r.ecartMoyen.toFixed(1).replace('.', ',')} mois`, resultat: r.justes === r.total ? 'juste' : 'faux', tempsMs: r.ms, revision: false, confiance: r.confiance, ecart: Math.round(r.ecartMoyen * 10) / 10 })
      }
    />
  );
}
import { RichText } from './RichText';
import './lecon.css';

const CHAMPS = new Set(['texte', 'question', 'revelation', 'enonce', 'consigne', 'legende', 'recto', 'verso', 'titre', 'points', 'cellules', 'libelle', 'colonnes', 'nom', 'explication']);

/** Le texte lisible d'une étape, pour JARVIS ; la révélation d'une prédiction n'est envoyée qu'une fois faite. */
function textesEtape(e: unknown, revele: boolean): string {
  const out: string[] = [];
  const walk = (v: unknown, cle: string) => {
    if (typeof v === 'string') {
      if (CHAMPS.has(cle) && (revele || cle !== 'revelation')) out.push(brut(v));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, cle));
    else if (v && typeof v === 'object') for (const [c, x] of Object.entries(v)) walk(x, CHAMPS.has(c) ? c : c === 'etapes' || c === 'lignes' || c === 'cartes' || c === 'evenements' ? cle : c);
  };
  walk(e, '');
  return out.join(' ');
}

export function LeconView({ lecon, onExit }: { lecon: TLecon; onExit: () => void }) {
  const [k, setKRaw] = useState(0);
  const [maxK, setMaxK] = useState(0);
  const setK = (i: number) => {
    setKRaw(i);
    setMaxK((m) => Math.max(m, Math.min(i, etapes.length - 1)));
  };
  const [ready, setReady] = useState<Record<number, boolean>>({});
  const etapes = lecon.etapes.filter((e) => e.type !== 'widget' || WIDGETS.has(e.widget) || import.meta.env.DEV);
  const e = etapes[k];
  const fin = k >= etapes.length;
  // Une étape interactive bloque la suite tant qu'elle n'est pas faite ; les autres se lisent.
  const bloquante = e && (e.type === 'predis' || e.type === 'check' || e.type === 'exemple');
  const canNext = !bloquante || ready[k];
  const done = () => setReady((r) => ({ ...r, [k]: true }));
  // Carte du contenu : ouverte = entamée, menée au bout = lue.
  useEffect(() => marquer(`lecon:${lecon.id}`, fin ? 'lu' : 'entame'), [lecon.id, fin]);
  useContexteJarvis({
    sujet: `la leçon « ${lecon.titre} », étape ${Math.min(k + 1, etapes.length)} sur ${etapes.length}`,
    faits: etapes
      .slice(0, Math.min(k + 1, etapes.length))
      .map((x, i) => textesEtape(x, i < k || !!ready[k]))
      .filter(Boolean)
      .join('\n'),
    pendantFocus: true,
  });

  return (
    <div className="lecon">
      <div className="lecon-head">
        <button type="button" className="route-abort" aria-label="Quitter la leçon" onClick={onExit}>
          <Icon d={ICON_PATHS.retour} size={16} />
          <span>Quitter</span>
        </button>
        <span className="mono accent">
          {lecon.eopn.join(' · ')} · {lecon.dureeMin} MIN
        </span>
        <span className="mono muted">
          {Math.min(k + 1, etapes.length)}/{etapes.length}
        </span>
      </div>
      <div className={etapes.length > 9 ? 'stepper-dense stepper-tres-dense' : etapes.length > 6 ? 'stepper-dense' : ''}>
      <Stepper steps={libelles(etapes)} current={Math.min(k, etapes.length - 1)} done={maxK} onPick={(i) => setK(i)} />
      </div>

      {k === 0 && (
        <header className="lecon-intro rise">
          <h1 className="serif lecon-h">{lecon.titre}</h1>
          <ul className="lecon-obj">
            {lecon.objectifs.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </header>
      )}

      {!fin && (
        <section className="lecon-step pop" key={k}>
          <Etape e={e} onDone={done} />
          {e.sources.length > 0 && <SourceLine ids={e.sources} />}
        </section>
      )}

      {fin ? (
        <div className="lecon-end rise">
          <span className="serif lecon-h">Leçon terminée.</span>
          <p className="feedback-text">Les compétences de cette leçon sont maintenant proposées en S’entraîner, au plus faible d’abord.</p>
          <button type="button" className="btn" onClick={onExit}>
            Retour
          </button>
        </div>
      ) : (
        <div className="lecon-nav">
          <button type="button" className="btn ghost small" disabled={k === 0} onClick={() => setK(k - 1)}>
            Précédent
          </button>
          <button type="button" className="btn small" disabled={!canNext} onClick={() => setK(k + 1)}>
            {k + 1 >= etapes.length ? 'Terminer' : 'Continuer'}
            <Icon d={ICON_PATHS.fleche} size={16} width={2} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Widgets du contenu déjà disponibles dans l'appli ; un widget inconnu n'est montré qu'en développement. */
const WIDGETS = new Set(['planche', 'carte', 'codage-sprint', 'barrage-planche', 'entree-air-mach', 'commandes-helicoptere', 'esc-organigramme', 'esc-frise', 'esc-insignes']);

function Etape({ e, onDone }: { e: TEtape; onDone: () => void }) {
  switch (e.type) {
    case 'texte':
      return (
        <p className="lecon-text">
          <RichText text={e.texte} />
        </p>
      );
    case 'predis':
      return <Predis e={e} onDone={onDone} />;
    case 'exemple':
      return <Exemple e={e} onDone={onDone} />;
    case 'widget':
      return <Widget e={e} />;
    case 'image':
      return <ImageAnnotee e={e} />;
    case 'comparaison':
      return (
        <div className="table-wrap">
          <span className="serif lecon-sub">{e.titre}</span>
          <table className="cmp">
            <thead>
              <tr>
                <th />
                {e.colonnes.map((c) => (
                  <th key={c} className="mono">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {e.lignes.map((l) => (
                <tr key={l.libelle}>
                  <th>{l.libelle}</th>
                  {l.cellules.map((c, i) => (
                    <td key={i} data-col={e.colonnes[i]}>
                      <RichText text={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'chronologie':
      return (
        <ol className="frise">
          {e.evenements.map((ev) => (
            <li key={ev.date + ev.titre}>
              <span className="mono accent frise-d">{ev.date}</span>
              <span className="serif frise-t">{ev.titre}</span>
              {ev.texte && (
                <span className="frise-x">
                  <RichText text={ev.texte} />
                </span>
              )}
            </li>
          ))}
        </ol>
      );
    case 'carte':
      return (
        <div className="lecon-map">
          <MapView dots selected={e.bases} route={e.route} />
          <p className="lecon-text">
            <RichText text={e.legende} />
          </p>
        </div>
      );
    case 'check':
      return <Check id={e.item} onDone={onDone} />;
    case 'piege':
      return (
        <p className="lecon-text lecon-piege">
          <b>Piège : </b>
          <RichText text={e.texte} />
        </p>
      );
    case 'cartes-memoire':
      return <Cartes e={e} />;
    case 'resume':
      return (
        <div className="lecon-resume panel">
          <span className="mono accent">À RETENIR</span>
          <ul>
            {e.points.map((p) => (
              <li key={p}>
                <RichText text={p} />
              </li>
            ))}
          </ul>
        </div>
      );
  }
}

function Predis({ e, onDone }: { e: Extract<TEtape, { type: 'predis' }>; onDone: () => void }) {
  const [pris, setPris] = useState<string | null>(null);
  const [libre, setLibre] = useState('');
  const engage = (v: string) => {
    setPris(v);
    onDone();
  };
  return (
    <div className="predis">
      <span className="mono accent">PRÉDIS D’ABORD</span>
      <p className="lecon-q serif">
        <RichText text={e.question} mesures={false} />
      </p>
      {!pris &&
        (e.choix ? (
          <div className="predis-choix">
            {e.choix.map((c) => (
              <button key={c} type="button" className="choice" onClick={() => engage(c)}>
                <span className="choice-label">{c}</span>
              </button>
            ))}
          </div>
        ) : (
          <form
            className="predis-libre"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (libre.trim()) engage(libre.trim());
            }}
          >
            <input className="trou" value={libre} onChange={(ev) => setLibre(ev.target.value)} placeholder="Ta réponse, en une ligne" aria-label="Ta prédiction" />
            <button type="submit" className="btn small" disabled={!libre.trim()}>
              Je m’engage
            </button>
          </form>
        ))}
      {pris && (
        <div className="feedback pop">
          <span className="mono muted">TU AS DIT : {pris}</span>
          <p className="lecon-text">
            <RichText text={e.revelation} />
          </p>
        </div>
      )}
    </div>
  );
}

function Exemple({ e, onDone }: { e: Extract<TEtape, { type: 'exemple' }>; onDone: () => void }) {
  const [n, setN] = useState(0);
  const show = () => {
    const m = n + 1;
    setN(m);
    if (m >= e.etapes.length) onDone();
  };
  return (
    <div className="exemple">
      <span className="mono accent">EXEMPLE RÉSOLU</span>
      <p className="lecon-q serif">
        <RichText text={e.enonce} mesures={false} />
      </p>
      <ol className="exemple-steps">
        {e.etapes.slice(0, n).map((s, i) => (
          <li key={i} className="pop">
            <span>
              <RichText text={s.texte} mesures={false} />
            </span>
            {s.resultat && <b className="mono accent">{s.resultat}</b>}
          </li>
        ))}
      </ol>
      {n < e.etapes.length && (
        <button type="button" className="btn ghost small" onClick={show}>
          {n === 0 ? 'Première étape' : 'Étape suivante'} ({n + 1}/{e.etapes.length})
        </button>
      )}
    </div>
  );
}

function Widget({ e }: { e: Extract<TEtape, { type: 'widget' }> }) {
  const p = e.params as Record<string, number>;
  return (
    <div className="lecon-widget">
      <p className="lecon-text">
        <RichText text={e.consigne} mesures={false} />
      </p>
      {e.widget === 'planche' ? (
        <Panel st={{ alt: p.alt ?? 3500, spd: p.spd ?? 140, hdg: p.hdg ?? 0, vs: p.vs ?? 0, bank: p.bank ?? 0, pitch: p.pitch ?? 0 }} />
      ) : e.widget === 'carte' ? (
        <MapView dots />
      ) : e.widget === 'codage-sprint' ? (
        <CodageEssai echelon={p.echelon} dureeS={p.dureeS} retourImmediat={(e.params as { retourImmediat?: boolean }).retourImmediat !== false} />
      ) : e.widget === 'barrage-planche' ? (
        <BarrageEssai echelon={p.echelon} dureeS={p.dureeS} />
      ) : e.widget === 'entree-air-mach' ? (
        <EntreeAir machMin={p.machMin} machMax={p.machMax} seuilReglage={p.seuilReglage} />
      ) : e.widget === 'commandes-helicoptere' ? (
        <Helico
          couplageCollectifCouple={(e.params as { couplageCollectifCouple?: boolean }).couplageCollectifCouple !== false}
          effetDeSol={(e.params as { effetDeSol?: boolean }).effetDeSol !== false}
          hauteurEffetDeSolRotor={Number((e.params as { hauteurEffetDeSolRotor?: number }).hauteurEffetDeSolRotor ?? 1)}
        />
      ) : e.widget === 'esc-organigramme' ? (
        <OrgaWidget params={e.params as { mode?: string; escadre?: string; filtre?: { type?: string } }} />
      ) : e.widget === 'esc-frise' ? (
        <FriseWidget depuis={String((e.params as { depuis?: string }).depuis ?? '2022-01-01')} />
      ) : e.widget === 'esc-insignes' ? (
        <Insignes unites={((e.params as { unites?: string[] }).unites ?? []) as string[]} />
      ) : (
        <p className="item-noimg mono faint">WIDGET « {e.widget.toUpperCase()} » À CODER · VISIBLE EN DÉVELOPPEMENT SEULEMENT</p>
      )}
    </div>
  );
}

function ImageAnnotee({ e }: { e: Extract<TEtape, { type: 'image' }> }) {
  const [sel, setSel] = useState<string | null>(null);
  const fil = [...REGISTRE.fil.values()][0] ?? '';
  const src = imageUrl(fil, e.image.fichier) ?? [...new Set(REGISTRE.fil.values())].map((f) => imageUrl(f, e.image.fichier)).find(Boolean);
  const r = e.reperes.find((x) => x.id === sel);
  return (
    <figure className="annotee">
      <div className="annotee-stage" style={{ aspectRatio: `${e.image.largeur} / ${e.image.hauteur}` }}>
        {src ? <img src={src} alt={e.image.alt} /> : <div className="item-noimg mono faint">IMAGE MANQUANTE</div>}
        {e.reperes.map((x, i) => (
          <button key={x.id} type="button" className={`pastille${sel === x.id ? ' on' : ''}`} style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%` }} onClick={() => setSel(x.id)} aria-label={x.nom}>
            {i + 1}
          </button>
        ))}
      </div>
      <figcaption className="mono faint">
        {e.image.legende ? `${e.image.legende} · ` : ''}
        {e.image.auteur} · {e.image.licence}
      </figcaption>
      {r ? (
        <div className="info-box panel pop" key={r.id}>
          <span className="serif info-h">{r.nom}</span>
          <p className="info-text">
            <RichText text={r.explication} />
          </p>
        </div>
      ) : (
        e.reperes.length > 0 && <p className="lecon-text muted">Touche les repères numérotés.</p>
      )}
    </figure>
  );
}

function Cartes({ e }: { e: Extract<TEtape, { type: 'cartes-memoire' }> }) {
  const [flip, setFlip] = useState<Set<number>>(new Set());
  return (
    <div className="cartes">
      {e.cartes.map((c, i) => (
        <button key={i} type="button" className={`carte-mem${flip.has(i) ? ' flip' : ''}`} onClick={() => setFlip((s) => new Set(s.has(i) ? [...s].filter((x) => x !== i) : [...s, i]))}>
          <span className="carte-mem-in">
            <span className="carte-mem-face">
              <RichText text={c.recto} mesures={false} />
            </span>
            <span className="carte-mem-face back">
              <RichText text={c.verso} mesures={false} />
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Check({ id, onDone }: { id: string; onDone: () => void }) {
  const { record } = useCarnet();
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [fini, setFini] = useState(false);
  const item = REGISTRE.items.get(id);
  if (!item) return null;
  return (
    <div className={`check${fini ? ' fini' : ''}`}>
      <ItemView
        item={item}
        seed={seed}
        head="VÉRIFICATION"
        onAnswer={(a) => {
          // Enregistré seulement si une séance est ouverte (leçon lancée depuis un parcours) ; sinon c'est de la découverte.
          record({
            module: 'banque',
            skill: item.competence,
            itemKey: item.id,
            eopn: item.eopn,
            format: item.format,
            echelon: item.niveau,
            seed,
            reponse: a.reponse,
            resultat: a.ok ? 'juste' : 'faux',
            tempsMs: a.ms,
            revision: false,
            ...(a.confiance ? { confiance: a.confiance } : {}),
            ...(a.piege ? { piege: a.piege } : {}),
          });
          setFini(true);
          onDone();
        }}
        onNext={() => undefined}
        nextLabel="Compris"
      />
    </div>
  );
}

const LIBELLE: Record<TEtape['type'], string> = {
  texte: 'Comprendre',
  predis: 'Prédis',
  exemple: 'Exemple',
  widget: 'Manipule',
  image: 'Observe',
  comparaison: 'Compare',
  chronologie: 'Frise',
  carte: 'Carte',
  check: 'Vérifie',
  piege: 'Piège',
  'cartes-memoire': 'Mémorise',
  resume: 'Résumé',
};

/** Libellés uniques pour le fil de la leçon (« Vérifie », « Vérifie 2 »…). */
function libelles(etapes: TEtape[]): string[] {
  const vus = new Map<string, number>();
  return etapes.map((e) => {
    const l = LIBELLE[e.type];
    const n = (vus.get(l) ?? 0) + 1;
    vus.set(l, n);
    return n > 1 ? `${l} ${n}` : l;
  });
}
