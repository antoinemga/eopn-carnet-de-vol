// Organigramme (spec esc-organigramme du fil 09) : découvrir (une escadre s'éclate en escadrons, un escadron
// en escadrilles) et reconstituer (ranger les escadrons sous leur escadre, une case « sans escadre » existe toujours).

import { useMemo, useRef, useState } from 'react';
import { ConfidencePicker, Verdict } from '../../../design/stark/components';
import { signal } from '../../../design/stark/feedback';
import type { TUnite } from '../../content/schema';
import type { Confiance } from '../../engine/types';
import { SourceLine } from '../ItemView';
import { actif, dateLisible, estChef, estCigogne, estEscadron, nomBase, ordreChef, organigramme } from '../../gen/escadrons';
import { makeRng, newSeed } from '../../lib/rng';
import { Pastille, UNITES, nomAv, uniteDe } from './fiche';

/** Bandeau d'une colonne : « 4E ESCADRE », « GROUPEMENT », ou « SANS ESCADRE ». */
const kicker = (e: TUnite | null) => (!e ? 'SANS ESCADRE' : e.rang === 'groupement' ? 'GROUPEMENT · ÉCOLE' : `${e.designation.match(/^\d+/)?.[0] ?? ''}E ESCADRE`);
const court = (e: TUnite) => e.designation.replace(/ escadre (de |aérienne de )?/, ' esc. ').replace(/^(\d+e) esc\. .*/, '$1 escadre');

export function OrgaDecouvrir({ seule, sommeil = false, selected, onSelect }: { seule?: string; sommeil?: boolean; selected?: string | null; onSelect?: (id: string) => void }) {
  const branches = organigramme(UNITES, { sommeil }).filter((b) => !seule || b.escadre?.id === seule);
  const [ouvertes, setOuvertes] = useState<Set<string>>(() => new Set(seule ? [] : []));
  const [esc, setEsc] = useState<string | null>(null);
  const [cigognes, setCigognes] = useState(false);
  const aCigogne = (u: TUnite) => (u.escadrilles ?? []).some(estCigogne);
  const nCig = branches.flatMap((b) => b.escadrons).flatMap((u) => (u.escadrilles ?? []).filter(estCigogne));
  const basculeCigognes = () => {
    const on = !cigognes;
    setCigognes(on);
    setEsc(null);
    setOuvertes(on ? new Set(branches.filter((b) => b.escadrons.some(aCigogne)).map((b) => b.escadre?.id ?? 'sans')) : new Set());
    signal(on ? 'projeter' : 'tick');
  };
  const bascule = (id: string) => {
    setOuvertes((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    signal('projeter');
    onSelect?.(id);
  };
  const tout = () => setOuvertes(new Set(branches.map((b) => b.escadre?.id ?? 'sans')));
  return (
    <div className="ob-orga">
      {!seule && (
        <div className="ob-orga-tools">
          <button type="button" className="ob-chip" onClick={tout}>
            Tout éclater
          </button>
          <button type="button" className="ob-chip" onClick={() => (setOuvertes(new Set()), setCigognes(false))}>
            Tout replier
          </button>
          {nCig.length > 0 && (
            <button type="button" className={`ob-chip ob-chip-cig${cigognes ? ' on' : ''}`} aria-pressed={cigognes} onClick={basculeCigognes}>
              Escadrilles à la cigogne
            </button>
          )}
        </div>
      )}
      {cigognes && !seule && (
        <div className="ob-cig-note">
          <p>
            <b>{nCig.length} escadrilles portent une cigogne</b>, réparties dans {new Set(branches.flatMap((b) => b.escadrons).filter(aCigogne).map((u) => u.id)).size} escadrons : la cigogne n’est pas réservée au 1/2 Cigognes. Chacune a la sienne (Guynemer, Fonck, Navarre…), écrite sous son nom.
          </p>
          <SourceLine ids={['es-aae-cigonex-2025']} statut="officiel" />
        </div>
      )}
      <div className={`ob-orga-grid${seule ? ' seule' : ''}${cigognes ? ' cig' : ''}`}>
        {branches.map((b) => {
          const id = b.escadre?.id ?? 'sans';
          const ouverte = ouvertes.has(id);
          return (
            <section key={id} className={`ob-br${ouverte ? ' ouverte' : ''}${b.escadre && !actif(b.escadre) ? ' dort' : ''}`}>
              <button type="button" className={`ob-esc-card lock-hover${selected === id ? ' on' : ''}`} aria-expanded={ouverte} onClick={() => bascule(id)}>
                <span className="mono accent ob-esc-k">{kicker(b.escadre)}</span>
                <span className="serif ob-esc-t">{b.escadre ? b.escadre.designation : 'Rattachées à leur base'}</span>
                <span className="mono faint ob-esc-m">
                  {b.escadre ? `${nomBase(b.escadre.base)} · ` : ''}
                  {b.escadrons.length} UNITÉ{b.escadrons.length > 1 ? 'S' : ''}
                </span>
                {b.escadre && b.escadre.appareils.length > 0 && <span className="mono ob-esc-av">{b.escadre.appareils.map(nomAv).join(' · ')}</span>}
              </button>
              {ouverte && (
                <div className="ob-fan">
                  <span className="ob-tronc" aria-hidden="true" />
                  <ul className="ob-fan-l">
                    {b.escadrons.map((u, i) => {
                      const montre = (esc === u.id || (cigognes && aCigogne(u))) && (u.escadrilles?.length ?? 0) > 0;
                      return (
                      <li key={u.id} style={{ animationDelay: `${i * 90}ms` }} className={`${actif(u) ? '' : 'dort'}${montre ? ' ouvert' : ''}${cigognes ? (aCigogne(u) ? ' cig-on' : ' cig-off') : ''}`}>
                        <button
                          type="button"
                          className={`ob-u lock-hover${selected === u.id ? ' on' : ''}`}
                          aria-expanded={esc === u.id}
                          onClick={() => {
                            setEsc((x) => (x === u.id ? null : u.id));
                            onSelect?.(u.id);
                            signal('tick');
                          }}
                        >
                          <span className="ob-u-n">{u.designation}</span>
                          <span className="mono faint ob-u-m">
                            {!b.escadre ? `${nomBase(u.base)} · ` : ''}
                            {u.appareils.map(nomAv).join(' · ') || ' '}
                          </span>
                          {!actif(u) && <span className="mono ob-u-s">EN SOMMEIL{u.fin ? ` · ${dateLisible(u.fin)}` : ''}</span>}
                        </button>
                        {montre && (
                          <ul className="ob-escl">
                            {u.escadrilles!.map((e, k) => (
                              <li key={e.id} style={{ animationDelay: `${k * 70}ms` }} className={cigognes ? (estCigogne(e) ? 'cig' : 'pas-cig') : undefined}>
                                <span className="mono ob-esc-n">{e.nom}</span>
                                {e.heritage && <span className="ob-esc-h">{e.heritage}</span>}
                                <Pastille statut={e.statut} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Reconstituer ----------

export interface ResultatOrga {
  justes: number;
  total: number;
  ms: number;
  confiance: Confiance;
  reponse: string;
  aide: boolean;
}

const SANS = 'sans';

export function OrgaReconstituer({ types = [], base, seed, onFini, onSuite, suiteLabel }: { types?: TUnite['type'][]; base?: string; seed?: number; onFini?: (r: ResultatOrga) => void; onSuite?: () => void; suiteLabel?: string }) {
  const graine = useRef(seed ?? newSeed()).current;
  const { jetons, colonnes } = useMemo(() => {
    const rng = makeRng(graine);
    const jetons = rng.shuffle(UNITES.filter((u) => estEscadron(u) && actif(u) && (base ? u.base === base : types.includes(u.type)) && u.statut !== 'incertain'));
    const ids = new Set(jetons.map((u) => u.parent).filter(Boolean));
    const colonnes = UNITES.filter((e) => estChef(e) && actif(e) && ids.has(e.id)).sort(ordreChef);
    return { jetons, colonnes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graine, base, types.join('+')]);
  const vraie = (u: TUnite) => (u.parent && colonnes.some((c) => c.id === u.parent) ? u.parent : SANS);
  const [place, setPlace] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [aide, setAide] = useState(false);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [fini, setFini] = useState(false);
  const t0 = useRef(performance.now());
  const reste = jetons.filter((u) => !place[u.id]);
  const nom = (u: TUnite) => (aide || !u.nomTradition ? u.designation : u.nomTradition);
  const poser = (col: string) => {
    if (!sel || fini) return;
    setPlace((p) => ({ ...p, [sel]: col }));
    const suivant = reste.find((u) => u.id !== sel);
    setSel(suivant?.id ?? null);
    signal('lock');
  };
  const justes = jetons.filter((u) => place[u.id] === vraie(u)).length;
  const verifier = () => {
    if (!conf) return;
    setFini(true);
    signal(justes === jetons.length ? 'juste' : 'faux');
    onFini?.({ justes, total: jetons.length, ms: Math.round(performance.now() - t0.current), confiance: conf, aide, reponse: jetons.map((u) => `${u.id}>${place[u.id]}`).join(',') });
  };
  const fautes = fini ? jetons.filter((u) => place[u.id] !== vraie(u)) : [];
  const Jeton = ({ u }: { u: TUnite }) => {
    const ok = fini ? place[u.id] === vraie(u) : undefined;
    const bonne = vraie(u) === SANS ? 'sans escadre' : court(uniteDe(vraie(u))!);
    return (
      <button
        type="button"
        className={`ob-jeton${sel === u.id ? ' on' : ''}${ok === true ? ' ok' : ok === false ? ' bad' : ''}`}
        onClick={() => !fini && (setSel(u.id), signal('tick'))}
        aria-pressed={sel === u.id}
        disabled={fini}
        title={fini ? u.designation : undefined}
      >
        <span>{fini ? u.designation : nom(u)}</span>
        {!aide && !fini && u.nomTradition && <span className="mono faint ob-j-av">{u.appareils.map(nomAv).join(' · ')}</span>}
        {ok === false && <span className="mono ob-j-fix">→ {bonne}</span>}
      </button>
    );
  };
  return (
    <div className="ob-reco">
      <div className="ob-reco-top">
        <p className="ob-reco-q">
          {sel ? (
            <>
              Range <b>{nom(jetons.find((u) => u.id === sel)!)}</b> : touche sa colonne.
            </>
          ) : reste.length ? (
            base ? 'Touche une unité, puis la colonne de son chef : escadre, école, ou personne.' : 'Touche un escadron, puis la colonne de son escadre.'
          ) : fini ? (
            `${justes} sur ${jetons.length} bien rangés.`
          ) : (
            'Tout est rangé. Déclare ta confiance, puis vérifie.'
          )}
        </p>
        {!fini && (
          <label className="ob-aide mono">
            <input type="checkbox" checked={aide} onChange={(e) => setAide(e.target.checked)} /> AFFICHER LES NUMÉROS (AIDE)
          </label>
        )}
      </div>
      {reste.length > 0 && (
        <div className="ob-reserve" aria-label="Escadrons à ranger">
          {reste.map((u) => (
            <Jeton key={u.id} u={u} />
          ))}
        </div>
      )}
      <div className="ob-cols">
        {[...colonnes.map((c) => ({ id: c.id, t: c.designation, b: nomBase(c.base) })), { id: SANS, t: 'Sans escadre', b: base ? 'rattachés à la base' : 'rattachés à leur base' }].map((c) => (
          <div
            key={c.id}
            role="button"
            tabIndex={0}
            className={`ob-col${sel && !fini ? ' cible' : ''}`}
            onClick={() => poser(c.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), poser(c.id))}
            aria-label={`Colonne ${c.t}`}
          >
            <span className="serif ob-col-t">{c.t}</span>
            <span className="mono faint ob-col-b">{c.b.toUpperCase()}</span>
            <div className="ob-col-l">
              {jetons
                .filter((u) => place[u.id] === c.id)
                .map((u) => (
                  <Jeton key={u.id} u={u} />
                ))}
            </div>
          </div>
        ))}
      </div>
      {!fini && reste.length === 0 && (
        <div className="ob-check">
          <ConfidencePicker value={conf} onChange={setConf} />
          <button type="button" className="btn" disabled={!conf} onClick={verifier}>
            Vérifier
          </button>
        </div>
      )}
      {fini && (
        <Verdict
          issue={justes === jetons.length ? 'juste' : justes >= jetons.length * 0.75 ? 'proche' : 'faux'}
          attendu={`${justes} / ${jetons.length}`}
          pourquoi={[
            fautes.length === 0
              ? 'Ordre de bataille reconstitué sans faute.'
              : [...new Set(fautes.map(vraie))]
                  .map((id) => (id === SANS ? 'Sans escadre : ces escadrons gardent un numéro d’origine mais dépendent directement de leur base.' : `${uniteDe(id)!.designation} : ${(uniteDe(id)!.reperes?.[0] ?? nomBase(uniteDe(id)!.base)).replace(/([^.!?])$/, '$1.')}`))
                  .join(' '),
            base
              ? `À retenir : une base n’est pas une escadre. Sur la ${nomBase(base)} : ${[...colonnes.map((c) => `${jetons.filter((u) => vraie(u) === c.id).length} sous ${c.rang === 'escadre' ? 'la ' : 'l’'}${court(c)}`), ...(jetons.some((u) => vraie(u) === SANS) ? [`${jetons.filter((u) => vraie(u) === SANS).length} sans escadre`] : [])].join(', ')}.`
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
          actions={
            onSuite && (
              <button type="button" className="btn" onClick={onSuite}>
                {suiteLabel ?? 'Suivant'}
              </button>
            )
          }
        />
      )}
    </div>
  );
}
