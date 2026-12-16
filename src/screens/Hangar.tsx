// Hangar : les appareils de l'armée de l'Air et de l'Espace, fiches sourcées livrées par le fil Hangar.
// Découvrir = la fiche (photo à repères, chiffres sourcés, comparateur, leçons) ; S'entraîner = les compétences hangar-*.

import { useEffect, useMemo, useRef, useState } from 'react';
import { SourceLine } from '../components/ItemView';
import { RichText } from '../components/RichText';
import { SkillChips, SkillTable } from '../components/Skills';
import { REGISTRE, imageUrl } from '../content/registry';
import { VuesAppareil } from '../components/VuesAppareil';
import { Grandeur } from '../components/Grandeur';
import { convertir, type UniteAero } from '../lib/grandeurs';
import { brut, ouvrirJarvis, useContexteJarvis } from '../jarvis/contexte';
import { BanqueDomaine, LeconsDomaine } from '../components/ContenuDomaine';
import { sourcesTexte } from '../jarvis/faits';
import type { TAppareil, TValeur } from '../content/schema';
import { useCarnet } from '../engine/carnet';
import { marquer } from '../engine/decouverte';
import { consumeParam } from '../lib/router';
import { Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { BanqueRun, LeconRun } from './Labo';
import './calcul.css';
import './hangar.css';
import './labo.css';

const FAMILLES: Record<TAppareil['famille'], string> = {
  combat: 'Combat',
  transport: 'Transport',
  ravitaillement: 'Ravitaillement',
  renseignement: 'Renseignement',
  helicoptere: 'Hélicoptères',
  drone: 'Drones',
  formation: 'Formation',
  liaison: 'Liaison',
};

const appareils = () => {
  const ordre = Object.keys(FAMILLES);
  return [...REGISTRE.appareils.values()].filter((a) => a.enService).sort((x, y) => ordre.indexOf(x.famille) - ordre.indexOf(y.famille));
};
/** Hangar des anciens : appareils retirés, du plus récemment retiré au plus ancien. Jamais mêlés à la flotte actuelle. */
const anciens = () =>
  [...REGISTRE.appareils.values()].filter((a) => !a.enService).sort((x, y) => Number(y.service.retrait?.valeur ?? 0) - Number(x.service.retrait?.valeur ?? 0));

export function Hangar() {
  const { mode, setMode } = useCarnet();
  // Lien profond vers une fiche : la fiche se lit en Découvrir.
  useEffect(() => {
    if (/[?&]appareil=/.test(window.location.hash) && mode !== 'decouvrir') setMode('decouvrir');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const quiz = mode === 'entrainer';
  const [run, setRun] = useState<{ c: string[]; seulement?: string[] } | null>(null);
  const [lecon, setLecon] = useState<string | null>(() => {
    const l = consumeParam('lecon');
    return l && REGISTRE.lecons.has(l) ? l : null;
  });
  if (run) return <BanqueRun competences={run.c} seulement={run.seulement} budget={run.seulement?.length ?? 10} route="hangar" onExit={() => setRun(null)} />;
  if (lecon) return <LeconRun id={lecon} route="hangar" onExit={() => setLecon(null)} />;
  return (
    <Shell
      route="hangar"
      hint={quiz ? 'Reconnaître, situer, chiffrer, comparer : les questions viennent des fiches sourcées.' : 'Touche les repères numérotés sur la photo. Chaque chiffre affiche sa source et son statut.'}
    >
      {appareils().length === 0 ? (
        <div className="page">
          <p className="launch-p">Les fiches du Hangar arrivent : aucune n’est encore livrée.</p>
        </div>
      ) : quiz ? (
        <Entrainer onRun={(c) => setRun({ c })} />
      ) : (
        <Explorer onLecon={setLecon} onOral={(id) => setRun({ c: [REGISTRE.items.get(id)!.competence], seulement: [id] })} />
      )}
    </Shell>
  );
}

// ---------- Découvrir ----------

function Explorer({ onLecon, onOral }: { onLecon: (id: string) => void; onOral: (item: string) => void }) {
  const list = appareils();
  const vieux = anciens();
  const [id, setId] = useState(() => {
    const a = consumeParam('appareil');
    return a && REGISTRE.appareils.has(a) ? a : list[0]?.id;
  });
  const [cmp, setCmp] = useState<string>('');
  const a = REGISTRE.appareils.get(id) ?? list[0];
  const b = cmp ? REGISTRE.appareils.get(cmp) : undefined;
  const familles = [...new Set(list.map((x) => x.famille))];
  const lecons = [...REGISTRE.lecons.values()].filter((l) => l.domaine === 'hangar');

  // Sur téléphone la flotte défile : l'appareil ouvert (lien profond, comparateur) est ramené au centre de la bande.
  const flotte = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = flotte.current;
    const on = nav?.querySelector<HTMLElement>('.hangar-tab.on');
    if (!nav || !on || nav.scrollWidth <= nav.clientWidth) return;
    const r = on.getBoundingClientRect();
    const n = nav.getBoundingClientRect();
    if (r.left >= n.left && r.right <= n.right) return;
    nav.scrollTo({ left: nav.scrollLeft + r.left - n.left - (n.width - r.width) / 2, behavior: 'auto' });
  }, [a.id]);

  return (
    <div className="hangar">
      <nav ref={flotte} className="hangar-flotte" aria-label="Flotte">
        {familles.map((f) => (
          <div key={f} className="hangar-fam">
            <span className="mono accent hangar-fam-h">{FAMILLES[f].toUpperCase()}</span>
            {list
              .filter((x) => x.famille === f)
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={`hangar-tab lock-hover${x.id === a.id ? ' on' : ''}`}
                  aria-pressed={x.id === a.id}
                  onClick={() => {
                    setId(x.id);
                    if (cmp === x.id) setCmp('');
                  }}
                >
                  <img src={imageUrl(REGISTRE.fil.get(x.id) ?? '', x.photo.fichier)} alt="" loading="lazy" />
                  <span>{x.nomCourt}</span>
                </button>
              ))}
          </div>
        ))}
        {vieux.length > 0 && (
          <div className="hangar-fam hangar-anciens">
            <span className="mono accent hangar-fam-h">ANCIENS</span>
            {vieux.map((x) => (
              <button
                key={x.id}
                type="button"
                className={`hangar-tab lock-hover${x.id === a.id ? ' on' : ''}`}
                aria-pressed={x.id === a.id}
                onClick={() => {
                  setId(x.id);
                  setCmp('');
                }}
              >
                <img src={imageUrl(REGISTRE.fil.get(x.id) ?? '', x.photo.fichier)} alt="" loading="lazy" />
                <span>{x.nomCourt}</span>
              </button>
            ))}
          </div>
        )}
      </nav>

      <Fiche key={a.id} a={a} b={b} cmp={cmp} setCmp={setCmp} others={(a.enService ? list : vieux).filter((x) => x.id !== a.id)} onOpen={setId} onOral={onOral} />

      {lecons.length > 0 && (
        <>
          <SectionHead title="Leçons du Hangar" caption="Pas à pas, avec questions" />
          <div className="labo-grid">
            {lecons.map((l) => (
              <button key={l.id} type="button" className="labo-card panel lock-hover" onClick={() => onLecon(l.id)}>
                <span className="mono accent">
                  {l.eopn.join(' · ')} · {l.dureeMin} MIN
                </span>
                <span className="serif labo-t">{l.titre}</span>
                <span className="mono muted">{l.objectifs[0]}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <LeconsDomaine domaines={['aeronautique']} titre="Comment ça vole" caption="Mécanique du vol, pas à pas" onLecon={onLecon} />
    </div>
  );
}

function Fiche({ a, b, cmp, setCmp, others, onOpen, onOral }: { a: TAppareil; b?: TAppareil; cmp: string; setCmp: (s: string) => void; others: TAppareil[]; onOpen: (id: string) => void; onOral: (item: string) => void }) {
  const [terme, setTerme] = useState<string | null>(null);
  const fil = REGISTRE.fil.get(a.id) ?? '';
  const t = terme ? REGISTRE.termes.get(terme) : undefined;
  const keys = useMemo(() => [...new Set([...Object.keys(a.specs), ...(b ? Object.keys(b.specs) : [])])], [a, b]);
  useContexteJarvis(useMemo(() => contexteAppareil(a), [a]));
  // Fiche regardée 8 s = découverte (la fiche ouverte par défaut ne compte pas d'office).
  useEffect(() => {
    const t = window.setTimeout(() => marquer(`appareil:${a.id}`, 'lu'), 8000);
    return () => window.clearTimeout(t);
  }, [a.id]);

  return (
    <article className="fiche">
      <header className="fiche-head rise">
        <span className="mono accent">
          {!a.enService && `ANCIEN · RETIRÉ EN ${String(a.service.retrait?.valeur ?? '?')} · `}
          {FAMILLES[a.famille].toUpperCase()} · {a.constructeur.toUpperCase()} · {a.pays.toUpperCase()}
        </span>
        <h2 className="serif fiche-h">{a.nom}</h2>
        <p className="fiche-resume">
          <RichText text={a.resume} onTerme={setTerme} />
        </p>
        <div className="fiche-roles">
          {a.roles.map((x) => (
            <span key={x} className="fiche-role">
              {x}
            </span>
          ))}
        </div>
      </header>

      <div className="rise d1">
        <VuesAppareil a={a} fil={fil} onTerme={setTerme} />
      </div>

      <div className="fiche-cols">
        <div className="fiche-main">
          {t && (
            <div className="panel info-box terme-box pop" key={t.id}>
              <span className="mono accent info-kick">GLOSSAIRE</span>
              <span className="serif info-h">{t.terme}</span>
              <p className="info-text">
                <RichText text={t.definition} onTerme={setTerme} />
              </p>
              {t.utile && <p className="info-tip">{t.utile}</p>}
              <button type="button" className="preset" onClick={() => setTerme(null)}>
                Fermer
              </button>
            </div>
          )}

          {a.sections.map((s) => (
            <details key={s.titre} className="fiche-sec" open={a.sections.indexOf(s) === 0}>
              <summary className="serif">{s.titre}</summary>
              {s.blocs.map((bl, i) => (
                <div key={i} className="fiche-bloc">
                  <p>
                    <RichText text={bl.texte} onTerme={setTerme} />
                  </p>
                  <SourceLine ids={bl.sources} />
                </div>
              ))}
            </details>
          ))}

          {a.differences.length > 0 && (
            <section className="fiche-diff">
              <SectionHead title="Ne pas confondre" />
              {a.differences.map((d, i) => {
                const o = REGISTRE.appareils.get(d.avec);
                return (
                  <div key={i} className="diff panel">
                    <span className="mono accent">{d.sujet.toUpperCase()}</span>
                    <div className="diff-cols">
                      <div>
                        <span className="cap muted">{a.nomCourt}</span>
                        <p>
                          <RichText text={d.ici} onTerme={setTerme} />
                        </p>
                      </div>
                      <div>
                        {o ? (
                          <button type="button" className="cap diff-link" onClick={() => onOpen(o.id)}>
                            {o.nomCourt} →
                          </button>
                        ) : (
                          <span className="cap muted">{d.avec}</span>
                        )}
                        <p>
                          <RichText text={d.laBas} onTerme={setTerme} />
                        </p>
                      </div>
                    </div>
                    <p className="info-tip">
                      <b>Pourquoi : </b>
                      <RichText text={d.pourquoi} onTerme={setTerme} />
                    </p>
                    <SourceLine ids={d.sources} />
                  </div>
                );
              })}
            </section>
          )}

          <Entretien a={a} onTerme={setTerme} onOral={onOral} />

          {a.anecdotes.length > 0 && (
            <section>
              <SectionHead title={a.entretien.length ? 'Pour aller plus loin' : 'Pour l’entretien'} caption="Anecdotes sourcées" />
              {a.anecdotes.map((x, i) => (
                <div key={i} className="fiche-bloc">
                  <p>
                    <RichText text={x.texte} onTerme={setTerme} />
                  </p>
                  <SourceLine ids={x.sources} />
                </div>
              ))}
            </section>
          )}
        </div>

        <aside className="fiche-side">
          <div className="panel fiche-specs">
            <div className="specs-head">
              <span className="mono accent">CARACTÉRISTIQUES</span>
              <label className="specs-cmp mono">
                <span>COMPARER</span>
                <select value={cmp} onChange={(e) => setCmp(e.target.value)} aria-label="Comparer avec">
                  <option value="">—</option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nomCourt}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <table className={`specs${b ? ' cmp2' : ''}`}>
              {b && (
                <thead>
                  <tr>
                    <th />
                    <th className="mono">{a.nomCourt}</th>
                    <th className="mono">{b.nomCourt}</th>
                  </tr>
                </thead>
              )}
              <tbody>
                <Ligne label={a.enService ? 'En service depuis' : 'Entrée en service'} va={a.service.depuis} vb={b?.service.depuis} cmp={!!b} annee />
                {!a.enService && <Ligne label="Retrait du service" va={a.service.retrait} vb={b?.service.retrait} cmp={!!b} annee />}
                <Ligne
                  label={a.enService ? `Effectif${a.service.effectif.date ? ` au ${a.service.effectif.date.split('-').reverse().join('/')}` : ''}` : 'Reçus par l’armée de l’Air'}
                  va={a.service.effectif}
                  vb={b?.service.effectif}
                  cmp={!!b}
                />
                {keys.map((k) => {
                  const sa = a.specs[k];
                  const sb = b?.specs[k];
                  return <Ligne key={k} label={(sa ?? sb)!.libelle} va={sa} vb={sb} cmp={!!b} />;
                })}
              </tbody>
            </table>
            <p className="specs-legend mono">
              <span className="statut s-officiel">OFFICIEL</span> armée de l’Air et de l’Espace, ministère · <span className="statut s-constructeur">CONSTR.</span> constructeur ·{' '}
              <span className="statut s-secondaire">SECOND.</span> autre source · — non publié
            </p>
          </div>
          {a.service.remarques && (
            <p className="sim-note">
              <RichText text={a.service.remarques} onTerme={setTerme} />
            </p>
          )}
          <p className="sim-note">
            Fiche vérifiée le {a.verifie.date.split('-').reverse().join('/')} par le {a.verifie.par}.
            {a.verifie.pointsOuverts.length > 0 && ` Points ouverts : ${a.verifie.pointsOuverts.join(' ; ')}.`}
          </p>
        </aside>
      </div>
    </article>
  );
}

const PREC: Record<string, string> = { exacte: '', environ: '≈ ', 'plus-de': '> ', 'moins-de': '< ', jusqua: 'jusqu’à ' };
const ABR: Record<string, string> = { officiel: 'OFF.', constructeur: 'CONSTR.', secondaire: 'SECOND.', incertain: 'INCERT.' };

/** Unités converties à l'affichage (la conversion en regard, la convention au toucher). */
const AERO = new Set<string>(['NM', 'km', 'kt', 'km/h', 'ft', 'm', 'ft/min', 'Mach']);

function fmt(v: TValeur | undefined, annee = false): string {
  if (!v || v.valeur === null) return '—';
  const n = typeof v.valeur === 'number' ? (annee ? String(v.valeur) : v.valeur.toLocaleString('fr-FR')) : v.valeur;
  const u = !v.unite || v.unite === 'unités' || annee || v.unite === 'Mach' ? '' : v.unite === 'personnes' && v.valeur === 1 ? ' personne' : ` ${v.unite}`;
  return `${PREC[v.precision ?? 'exacte'] ?? ''}${v.unite === 'Mach' ? `Mach ${n}` : n}${u}`;
}

function Cell({ v, annee }: { v?: TValeur; annee?: boolean }) {
  const src = v?.sources.map((s) => REGISTRE.sources.get(s)).filter(Boolean) ?? [];
  const title = [v?.note, ...src.map((s) => `${s!.editeur} : ${s!.titre}`)].filter(Boolean).join('\n');
  return (
    <td className="mono" title={title}>
      <span className="spec-v">
        {v && typeof v.valeur === 'number' && !annee && v.unite && AERO.has(v.unite) && (v.unite === 'Mach' || convertir(v.valeur, v.unite as UniteAero)) ? (
          <>
            {PREC[v.precision ?? 'exacte'] ?? ''}
            <Grandeur v={v.valeur} u={v.unite as UniteAero} />
          </>
        ) : (
          fmt(v, annee)
        )}
      </span>
      {v && v.valeur !== null && <span className={`statut s-${v.statut}`}>{ABR[v.statut]}</span>}
    </td>
  );
}

/** Ce que JARVIS reçoit de la fiche : résumé, chiffres avec leur statut, sources. */
function contexteAppareil(a: TAppareil) {
  const ids: string[] = [];
  const lignes = Object.values(a.specs).map((v) => {
    ids.push(...v.sources);
    return `- ${v.libelle} : ${fmt(v)}${v.valeur === null ? '' : ` [${v.statut}]`}${v.note ? ` (${v.note})` : ''}`;
  });
  ids.push(...a.service.effectif.sources, ...a.service.depuis.sources);
  return {
    sujet: `la fiche du ${a.nom} dans le Hangar`,
    faits: [
      `${a.nom} (${a.constructeur}, ${a.pays}) : ${brut(a.resume)}`,
      `${a.enService ? '' : `Appareil retiré du service (${fmt(a.service.retrait, true)}). `}${a.enService ? 'En service depuis' : 'Entré en service en'} ${fmt(a.service.depuis, true)} ; ${a.enService ? 'effectif' : 'reçus au total'} : ${a.service.effectif.valeur === null ? `non publié${a.service.effectif.note ? ` (${a.service.effectif.note})` : ''}` : fmt(a.service.effectif)}${a.service.effectif.date ? ` au ${a.service.effectif.date}` : ''}.`,
      'Caractéristiques :',
      ...lignes,
      sourcesTexte(ids),
    ].join('\n'),
  };
}

const TYPES_ENTRETIEN: Record<TAppareil['entretien'][number]['type'], string> = {
  role: 'MISSION',
  unites: 'UNITÉS ET BASES',
  chiffre: 'CHIFFRE CLÉ',
  actualite: 'ACTUALITÉ',
  histoire: 'HISTOIRE',
};
const ORDRE_ENTRETIEN = Object.keys(TYPES_ENTRETIEN);

/** Les faits que le jury attend, dans l'ordre d'une présentation de trente secondes, avec l'entraînement à l'oral. */
function Entretien({ a, onTerme, onOral }: { a: TAppareil; onTerme: (t: string) => void; onOral: (item: string) => void }) {
  if (!a.entretien.length) return null;
  const faits = [...a.entretien].sort((x, y) => ORDRE_ENTRETIEN.indexOf(x.type) - ORDRE_ENTRETIEN.indexOf(y.type));
  const oral = `hg-oral30-${a.id}`;
  return (
    <section className="fiche-ent">
      <SectionHead title="Pour l’entretien" caption="L’ordre d’une présentation de 30 secondes" right={`${faits.length} FAITS`} />
      <ol className="fiche-ent-liste">
        {faits.map((f, i) => (
          <li key={i} className="fiche-ent-fait">
            <span className="mono accent fiche-ent-type">{TYPES_ENTRETIEN[f.type]}</span>
            <p>
              <RichText text={f.texte} onTerme={onTerme} />
            </p>
            <SourceLine ids={f.sources} statut={f.statut} date={f.date} />
          </li>
        ))}
      </ol>
      <div className="fiche-ent-actions">
        {REGISTRE.items.has(oral) && (
          <button type="button" className="btn" onClick={() => onOral(oral)}>
            Me présenter le {a.nomCourt} en 30 s
            <Icon d={ICON_PATHS.fleche} size={20} width={2} />
          </button>
        )}
        <button
          type="button"
          className="btn ghost"
          onClick={() =>
            ouvrirJarvis({
              question: `Donne-moi une présentation modèle du ${a.nomCourt} pour l’entretien, en 30 secondes à l’oral (80 mots environ), dans l’ordre mission, unités, chiffre clé daté, actualité. Puis les deux erreurs à ne pas faire devant le jury.`,
              envoyer: true,
            })
          }
        >
          Présentation modèle · JARVIS
        </button>
      </div>
    </section>
  );
}

function Ligne({ label, va, vb, cmp, annee }: { label: string; va?: TValeur; vb?: TValeur; cmp: boolean; annee?: boolean }) {
  return (
    <tr>
      <th>{label}</th>
      <Cell v={va} annee={annee} />
      {cmp && <Cell v={vb} annee={annee} />}
    </tr>
  );
}

// ---------- S'entraîner ----------

function Entrainer({ onRun }: { onRun: (c: string[]) => void }) {
  const { etats } = useCarnet();
  const [skill, setSkill] = useState<string | null>(null);
  const comps = [...REGISTRE.competences.values()].filter((c) => c.domaine === 'hangar');
  const count = (c: string) => [...REGISTRE.items.values()].filter((i) => i.competence === c).length;
  const opts = comps.filter((c) => count(c.id) > 0).map((c) => ({ id: c.id, name: c.nom }));
  return (
    <div className="page">
      <div className="launch-grid">
        <section className="launch panel rise d1">
          <span className="mono accent launch-eopn">EOPN-020 · CULTURE AÉRONAUTIQUE · ENTRETIEN</span>
          <h2 className="serif launch-h">Le Hangar</h2>
          <p className="launch-p">
            Reconnaître un appareil sur un détail, situer ses éléments, retenir ses chiffres officiels, distinguer deux versions. Chaque réponse s’appuie sur une
            fiche sourcée.
          </p>
          <SkillChips options={opts} value={skill} onChange={setSkill} />
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun(skill ? [skill] : opts.map((o) => o.id))}>
              Lancer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <span className="mono muted">{(skill ? count(skill) : opts.reduce((s, o) => s + count(o.id), 0)).toString()} QUESTIONS DISPONIBLES</span>
          </div>
        </section>
        <BanqueDomaine
          domaines={['aeronautique']}
          className="rise d2"
          eyebrow="EOPN-020 · MÉCANIQUE DU VOL · TECHNIQUE"
          titre="Comment ça vole"
          texte="Portance, traînée, facteur de charge, décrochage, motorisation : les principes que le jury attend d’un futur pilote, appliqués aux appareils du Hangar."
          onRun={onRun}
        />
        <section className="launch panel rise d3">
          <span className="mono accent launch-eopn">MÉTHODE</span>
          <h2 className="serif launch-h">Lire un avion</h2>
          <ol className="howto">
            <li>
              <b>Silhouette d’abord :</b> aile, dérive, entrées d’air, nombre de places sous la verrière.
            </li>
            <li>
              <b>Puis le détail qui tranche :</b> souris, perche, canon, nacelles.
            </li>
            <li>
              <b>Les chiffres :</b> retiens l’ordre de grandeur et la source. Le jury préfère « environ, selon l’armée de l’Air » à un chiffre faux.
            </li>
          </ol>
        </section>
      </div>
      <details className="prep-comp rise d3">
        <summary>
          <span className="cap">Détail par compétence</span>
          <span className="mono faint">Échelon de 1 à 5</span>
        </summary>
        <div className="table-wrap">
        <SkillTable etat={etats.banque} options={opts} eopn={(id) => REGISTRE.competences.get(id)?.eopn.join(' · ') ?? ''} />
      </div>
      </details>
    </div>
  );
}
