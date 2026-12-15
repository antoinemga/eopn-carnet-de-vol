// Fiche d'une unité (escadre ou escadron) : nom éclaté en ses morceaux, base, appareils, escadre, escadrilles,
// histoire datée, repères. Chaque fait porte son statut ; un élément « incertain » est marqué « à vérifier ».

import { HoloPanel, SourceTag, type SourceRef } from '../../../design/stark/components';
import { REGISTRE } from '../../content/registry';
import type { TUnite } from '../../content/schema';
import { actif, dateLisible, lire, nomBase, ordinal, ordinalF, typeLabel } from '../../gen/escadrons';
import { go } from '../../lib/router';
import { nomAppareil } from '../Unites';
import { brut, useContexteJarvis } from '../../jarvis/contexte';
import { sourcesTexte } from '../../jarvis/faits';

export const UNITES: TUnite[] = [...REGISTRE.unites.values()];
export const uniteDe = (id: string | null | undefined) => (id ? REGISTRE.unites.get(id) : undefined);
export const nomAv = nomAppareil;

export const sourcesDe = (ids: string[]): SourceRef[] =>
  ids.flatMap((id) => {
    const s = REGISTRE.sources.get(id);
    return s ? [{ titre: s.titre, editeur: s.editeur, url: s.url }] : [];
  });

export function Pastille({ statut }: { statut: string }) {
  if (statut === 'incertain') return <span className="mono ob-averif">À VÉRIFIER</span>;
  return <span className={`mono ob-st ob-st-${statut}`}>{statut === 'officiel' ? 'OFFICIEL' : statut === 'constructeur' ? 'CONSTR.' : 'SECOND.'}</span>;
}

/** Le nom d'une unité, éclaté : chaque morceau dit ce qu'il signifie. Rien n'est développé sans source. */
export function Decodeur({ u }: { u: TUnite }) {
  const l = lire(u);
  if (!l.sigle) return <p className="serif ob-nom-entier">{u.designation}</p>;
  const m: { t: string; l: string; cls?: string }[] = [
    { t: l.sigle, l: l.developpe ?? 'sigle : développement pas encore sourcé ici' },
    { t: l.escadron!, l: `${ordinal(l.escadron!)} escadron de l’escadre` },
    { t: `/${l.escadre}`, l: `${ordinalF(l.escadre!)} escadre` },
  ];
  if (l.nom) m.push({ t: l.nom, l: 'nom de tradition', cls: 'serif' });
  return (
    <div className="ob-dec" aria-label={`${u.designation} : ${m.map((x) => `${x.t}, ${x.l}`).join(' ; ')}`}>
      <div className="ob-toks" aria-hidden="true">
        {m.map((x, i) => (
          <span key={i} className={`ob-tok ${x.cls ?? 'mono'}`} style={{ animationDelay: `${i * 70}ms` }}>
            {x.t}
            <sup className="mono">{i + 1}</sup>
          </span>
        ))}
      </div>
      <ol className="ob-dec-l" aria-hidden="true">
        {m.map((x, i) => (
          <li key={i} style={{ animationDelay: `${140 + i * 100}ms` }}>
            <span className="mono accent">{i + 1}</span>
            <span>{x.l}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function UniteFiche({ u, onSelect, surligne }: { u: TUnite; onSelect?: (id: string) => void; surligne?: Set<string> }) {
  const parent = uniteDe(u.parent);
  const enfants = UNITES.filter((x) => x.parent === u.id).sort((a, b) => (a.numero ?? '').localeCompare(b.numero ?? ''));
  const ouvre = (id: string) => (onSelect ? onSelect(id) : undefined);
  const hl = (r: string) => (surligne?.has(r) ? ' ob-hl' : '');
  useContexteJarvis({
    sujet: `la fiche de l’unité ${u.designation} (menu Escadres et escadrons)`,
    faits: [
      `${u.designation} : ${typeLabel(u.type)}, ${u.rang ?? 'unité'}, ${actif(u) ? 'active' : 'en sommeil ou dissoute'}. Base : ${nomBase(u.base)}.`,
      u.appareils.length ? `Appareils : ${u.appareils.map(nomAppareil).join(', ')}.` : '',
      parent ? `Rattachée à : ${parent.designation}.` : '',
      enfants.length ? `Unités subordonnées : ${enfants.map((x) => x.designation).join(', ')}.` : '',
      ...u.missions.map((m) => `Mission : ${brut(m)}`),
      u.devise ? `Devise : « ${u.devise.texte} » [${u.devise.statut}]` : '',
      ...(u.jalons ?? []).map((j) => `${j.date} : ${brut(j.texte)}`),
      u.traditions ? `Traditions : ${brut(u.traditions)}` : '',
      `Statut de la fiche : ${u.statut}, vérifiée le ${u.verifie}.`,
      sourcesTexte(u.sources),
    ]
      .filter(Boolean)
      .join('\n'),
  });
  return (
    <HoloPanel kicker={`${typeLabel(u.type).toUpperCase()} · ${(u.rang ?? 'unité').toUpperCase()}`} title={u.designation} from="right" playKey={u.id} className="ob-fiche">
      <div className="ob-fiche-in">
      {!actif(u) && (
        <p className="mono ob-sommeil">
          {u.etat === 'dissous' ? 'DISSOUS' : 'EN SOMMEIL'}
          {u.fin ? ` DEPUIS LE ${dateLisible(u.fin).toUpperCase()}` : ''}
        </p>
      )}
      {u.rang === 'escadron' && <Decodeur u={u} />}
      <dl className="ob-faits">
        <div className={hl('base')}>
          <dt className="cap faint">Base</dt>
          <dd>{nomBase(u.base)}</dd>
        </div>
        {u.appareils.length > 0 && (
          <div className={hl('base')}>
            <dt className="cap faint">Appareils</dt>
            <dd className="ob-avs">
              {u.appareils.map((a) =>
                REGISTRE.appareils.has(a) ? (
                  <button key={a} type="button" className="ob-av lock-hover" onClick={() => go('hangar', { appareil: a })} title="Ouvrir la fiche au Hangar">
                    {nomAv(a)}
                  </button>
                ) : (
                  <span key={a} className="ob-av off">
                    {nomAv(a)}
                  </span>
                ),
              )}
            </dd>
          </div>
        )}
        {parent && (
          <div>
            <dt className="cap faint">Escadre</dt>
            <dd>
              <button type="button" className="ob-lien" onClick={() => ouvre(parent.id)} disabled={!onSelect}>
                {parent.designation}
              </button>
            </dd>
          </div>
        )}
        {u.rang === 'escadron' && !u.parent && (
          <div>
            <dt className="cap faint">Escadre</dt>
            <dd className="muted">Aucune : rattaché à sa base</dd>
          </div>
        )}
        {enfants.length > 0 && (
          <div>
            <dt className="cap faint">Escadrons</dt>
            <dd className="ob-avs">
              {enfants.map((e) => (
                <button key={e.id} type="button" className={`ob-av lock-hover${actif(e) ? '' : ' dort'}`} onClick={() => ouvre(e.id)} disabled={!onSelect}>
                  {e.designation}
                </button>
              ))}
            </dd>
          </div>
        )}
        {u.missions[0] && (
          <div>
            <dt className="cap faint">Mission</dt>
            <dd>{u.missions[0]}</dd>
          </div>
        )}
        {u.devise && (
          <div>
            <dt className="cap faint">Devise</dt>
            <dd className="serif">
              « {u.devise.texte} » <Pastille statut={u.devise.statut} />
            </dd>
          </div>
        )}
      </dl>
      {u.escadrilles && u.escadrilles.length > 0 && (
        <section className={`ob-sec${hl('escadrille')}`}>
          <span className="cap faint">Escadrilles de tradition</span>
          <ul className="ob-escs">
            {u.escadrilles.map((e) => (
              <li key={e.id}>
                <span className="mono ob-esc-n">{e.nom}</span>
                <span className="ob-esc-h">{e.heritage ?? <span className="faint">Héritage non renseigné.</span>}</span>
                <Pastille statut={e.statut} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {u.jalons && u.jalons.length > 0 && (
        <section className={`ob-sec${hl('histoire')}${hl('recent')}`}>
          <span className="cap faint">Histoire datée</span>
          <ol className="ob-jalons">
            {[...u.jalons]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((j, i) => (
                <li key={i}>
                  <span className="mono ob-j-d">{dateLisible(j.date)}</span>
                  <span>
                    {j.texte} <Pastille statut={j.statut} />
                  </span>
                </li>
              ))}
          </ol>
        </section>
      )}
      {u.reperes && u.reperes.length > 0 && (
        <section className="ob-sec">
          <span className="cap faint">À retenir</span>
          <ul className="ob-reps">
            {u.reperes.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>
      )}
      {u.traditions && <p className="ob-note">{u.traditions}</p>}
      <SourceTag statut={u.statut} sources={sourcesDe(u.sources)} date={u.verifie} />
      </div>
    </HoloPanel>
  );
}
