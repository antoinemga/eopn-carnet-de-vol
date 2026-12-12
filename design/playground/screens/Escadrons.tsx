import { useMemo, useState } from 'react';
import unitesJson from '../../../content/escadrons/unites.json';
import sourcesEsc from '../../../content/escadrons/sources.json';
import sourcesEp from '../../../content/epreuves/sources.json';
import { BASES, FRANCE_PATH, VOISINS_PATH } from '../../../src/geo/carte-data';
import { BASES_OUTRE } from '../../../src/geo/bases-outre';
import { ConfidencePicker, HoloPanel, SourceTag, Verdict, type Confiance, type Issue, type SourceRef, type Statut } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { Bilan } from './Entrainement';

// Planche Escadres et escadrons. Données : content/escadrons/unites.json (fil Escadres, 61 unités,
// escadrilles, jalons, devises). Le design n'ajoute aucun fait : ce qui manque n'est pas affiché.

type TypeU = 'chasse' | 'transport' | 'ravitaillement' | 'helicoptere' | 'drone' | 'renseignement' | 'formation' | 'autre';
interface Fait {
  texte: string;
  statut: Statut;
  sources: string[];
}
interface Jalon extends Fait {
  date: string;
}
interface Escadrille {
  id: string;
  nom: string;
  heritage?: string;
  statut: Statut;
  sources: string[];
}
interface Unite {
  id: string;
  designation: string;
  type: TypeU;
  base: string;
  appareils: string[];
  missions: string[];
  rang: 'escadre' | 'escadron' | 'autre';
  parent?: string;
  numero?: string;
  nomTradition?: string;
  escadrilles?: Escadrille[];
  jalons?: Jalon[];
  reperes?: string[];
  devise?: Fait;
  etat?: 'en-sommeil' | 'dissous';
  fin?: string;
  statut: Statut;
  sources: string[];
  verifie: string;
}
const TOUTES = (unitesJson as unknown as { unites: Unite[] }).unites;
const ESCADRES = TOUTES.filter((u) => u.rang === 'escadre');
const UNITES_TOUTES = TOUTES.filter((u) => u.rang !== 'escadre');
const actif = (u: Unite) => !u.etat;
const PAR_ID = new Map(TOUTES.map((u) => [u.id, u]));

type Src = { id: string; titre: string; editeur?: string; url?: string };
const SRC = new Map([...(sourcesEsc.sources as Src[]), ...(sourcesEp.sources as Src[])].map((s) => [s.id, s]));
const sourcesDe = (ids: string[]): SourceRef[] =>
  ids
    .map((i) => SRC.get(i))
    .filter(Boolean)
    .map((s) => ({ titre: s!.titre, editeur: s!.editeur, url: s!.url }));

const appareilsMods = import.meta.glob('../../../content/hangar/appareils/*.json', { eager: true, import: 'default' }) as Record<
  string,
  { id: string; nomCourt: string }
>;
const NOM_AV = new Map(Object.values(appareilsMods).map((a) => [a.id, a.nomCourt]));
const nomAv = (id: string) => NOM_AV.get(id) ?? id;

const TYPES: { id: TypeU; label: string; sigle: string }[] = [
  { id: 'chasse', label: 'Chasse', sigle: 'CH' },
  { id: 'transport', label: 'Transport', sigle: 'TR' },
  { id: 'ravitaillement', label: 'Ravitaillement', sigle: 'RV' },
  { id: 'helicoptere', label: 'Hélicoptères', sigle: 'HE' },
  { id: 'drone', label: 'Drones', sigle: 'DR' },
  { id: 'renseignement', label: 'Renseignement', sigle: 'RE' },
  { id: 'formation', label: 'Formation', sigle: 'FO' },
  { id: 'autre', label: 'Autres', sigle: 'AU' },
];
const typeDe = (t: TypeU) => TYPES.find((x) => x.id === t)!;

const nomBase = (id: string) => {
  const b = BASES.find((x) => x.id === id);
  if (b) return `BA ${b.num} ${b.nom}`;
  const o = BASES_OUTRE.find((x) => x.id === id);
  return o ? `${id.startsWith('da') ? 'DA' : 'BA'} ${o.num} ${o.nom}` : id;
};
const nomBaseCourt = (id: string) => BASES.find((x) => x.id === id)?.nom ?? BASES_OUTRE.find((x) => x.id === id)?.nom ?? id;

/* ---------- Lire un nom d'unité ---------- */
// Sigles dont le développement est sourcé dans les données du fil Escadres (12/12/2026). Les autres restent non développés.
const SIGLES: Record<string, string> = {
  EC: 'escadron de chasse',
  ECE: 'escadron de chasse et d’expérimentation',
  ET: 'escadron de transport',
  ERVTS: 'escadron de ravitaillement en vol et de transport stratégiques',
  EH: 'escadron d’hélicoptères',
  ED: 'escadron de drones',
};
const TRADITION = new Set(['GC', 'RC']);
const ordinal = (n: string) => (n === '1' ? '1er' : `${n}e`);
const annee = (d: string) => d.slice(0, 4);
const fr = (d: string) => (d.length === 10 ? new Date(d).toLocaleDateString('fr-FR') : d.length === 7 ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : d);

interface Morceau {
  t: string;
  l: string;
  nom?: boolean;
}
/** Décomposition fondée sur les champs (numero, parent, nomTradition), jamais devinée depuis le texte seul. */
function morceauxDe(u: Unite): Morceau[] {
  if (!u.numero) return [];
  const [n, m] = u.numero.split('/');
  const sigle = u.designation.split(' ')[0];
  const parent = u.parent ? PAR_ID.get(u.parent) : undefined;
  const out: Morceau[] = [
    {
      t: sigle,
      l: SIGLES[sigle] ?? (TRADITION.has(sigle) ? 'désignation de tradition : une exception, pas la règle' : 'sigle : développement pas encore sourcé'),
    },
    { t: n, l: `rang : ${ordinal(n)} escadron de l’escadre` },
    {
      t: `/${m}`,
      l: parent ? `${parent.designation}` : `numéro d’origine : aucune ${ordinal(m)} escadre active, l’unité est rattachée à sa base`,
    },
  ];
  if (u.nomTradition) out.push({ t: u.nomTradition, l: 'nom de tradition', nom: true });
  return out;
}

/* ---------- Écran ---------- */
type Mode = 'decouvrir' | 'entrainer';

export function Escadrons() {
  const [mode, setMode] = useState<Mode>('decouvrir');
  const actives = UNITES_TOUTES.filter(actif);
  return (
    <div className="esc">
      <div className="hg-top">
        <div className="hg-id">
          <span className="cap accent">
            {ESCADRES.filter(actif).length} escadres · {actives.length} unités actives · {new Set(actives.map((u) => u.base)).size} bases
          </span>
          <h2 className="serif hg-nom">Ordre de bataille</h2>
        </div>
        <div className="seg mini hg-mode" role="tablist" aria-label="Mode" style={{ ['--n' as string]: 2 }}>
          {(
            [
              ['decouvrir', 'Découvrir'],
              ['entrainer', 'S’entraîner'],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'on' : ''}
              onClick={() => (setMode(m), signal('projeter'))}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {mode === 'decouvrir' ? <Decouvrir /> : <Entrainer />}
    </div>
  );
}

function Decouvrir() {
  const [vue, setVue] = useState<'carte' | 'organigramme'>('carte');
  const [sommeil, setSommeil] = useState(false);
  const [unite, setUnite] = useState<string>('ec-1-3-navarre');
  const u = PAR_ID.get(unite) ?? null;
  const nSommeil = UNITES_TOUTES.filter((x) => !actif(x)).length;
  return (
    <div className="esc-grid">
      <section className="esc-carte-col">
        <div className="esc-sous">
          <div className="seg mini" role="tablist" aria-label="Vue" style={{ ['--n' as string]: 2 }}>
            {(
              [
                ['carte', 'Carte des bases'],
                ['organigramme', 'Organigramme'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={vue === k}
                className={vue === k ? 'on' : ''}
                onClick={() => (setVue(k), signal('projeter'))}
              >
                {l}
              </button>
            ))}
          </div>
          <button type="button" className={`chip${sommeil ? ' on' : ''}`} aria-pressed={sommeil} onClick={() => setSommeil((s) => !s)}>
            Unités en sommeil <span className="mono faint">{nSommeil}</span>
          </button>
        </div>
        {vue === 'carte' ? (
          <CarteBases sommeil={sommeil} unite={unite} choisir={setUnite} />
        ) : (
          <Organigramme sommeil={sommeil} unite={unite} choisir={setUnite} />
        )}
      </section>
      <aside className="hg-side">{u ? <Fiche u={u} key={u.id} choisir={setUnite} /> : null}</aside>
    </div>
  );
}

/* ---------- Carte des bases (geste : projeter, verrouiller) ---------- */
function CarteBases({ sommeil, unite, choisir }: { sommeil: boolean; unite: string; choisir: (id: string) => void }) {
  const [type, setType] = useState<TypeU | null>(null);
  const [base, setBase] = useState<string>(PAR_ID.get(unite)?.base ?? 'ba133');
  const pool = UNITES_TOUTES.filter((u) => (sommeil || actif(u)) && (!type || u.type === type));
  const parBase = useMemo(() => {
    const m = new Map<string, Unite[]>();
    for (const u of pool) m.set(u.base, [...(m.get(u.base) ?? []), u]);
    return m;
  }, [pool]);
  const ici = parBase.get(base) ?? [];
  const sel = BASES.find((b) => b.id === base && parBase.has(b.id));
  const prendre = (id: string) => (setBase(id), choisir(parBase.get(id)![0].id), signal('lock'));
  return (
    <>
      <div className="hg-familles" role="group" aria-label="Type d’unité">
        <button type="button" className={`chip${!type ? ' on' : ''}`} onClick={() => setType(null)}>
          Toutes
        </button>
        {TYPES.filter((t) => UNITES_TOUTES.some((u) => u.type === t.id && (sommeil || actif(u)))).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`chip${type === t.id ? ' on' : ''}`}
            aria-pressed={type === t.id}
            onClick={() => (setType((x) => (x === t.id ? null : t.id)), signal('tick'))}
          >
            {t.label} <span className="mono faint">{UNITES_TOUTES.filter((u) => u.type === t.id && (sommeil || actif(u))).length}</span>
          </button>
        ))}
      </div>
      <div className="esc-carte">
        <svg viewBox="20 0 1200 1060" role="img" aria-label="Carte des bases et de leurs unités">
          <path d={VOISINS_PATH} className="m-voisins" />
          <path d={FRANCE_PATH} className="m-france" />
          {BASES.map((b) => {
            const n = parBase.get(b.id)?.length ?? 0;
            if (!n) return <circle key={b.id} cx={b.x} cy={b.y} r={3.5} className="esc-vide" />;
            const on = base === b.id;
            const r = 12 + n * 2.6;
            return (
              <g
                key={b.id}
                className={`esc-b${on ? ' on' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`BA ${b.num} ${b.nom} : ${n} unité${n > 1 ? 's' : ''}`}
                onClick={() => prendre(b.id)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), prendre(b.id))}
              >
                <title>{`BA ${b.num} ${b.nom}`}</title>
                <circle cx={b.x} cy={b.y} r={Math.max(26, r + 6)} className="m-hit" />
                <circle cx={b.x} cy={b.y} r={r} className="esc-dot" />
                <text x={b.x} y={b.y + 5.5} textAnchor="middle" className="esc-n">
                  {n}
                </text>
              </g>
            );
          })}
          {sel && (
            <g key={sel.id} className="esc-lock" transform={`translate(${sel.x} ${sel.y})`} aria-hidden="true">
              {[0, 90, 180, 270].map((a) => (
                <path key={a} d="M -34 -22 L -34 -34 L -22 -34" transform={`rotate(${a})`} style={{ ['--r' as string]: `${a}deg` }} />
              ))}
              <text x={0} y={-46} textAnchor="middle" className="esc-lock-l">{`BA ${sel.num} ${sel.nom}`}</text>
            </g>
          )}
        </svg>
      </div>
      <div className="esc-hors" role="group" aria-label="Hors métropole">
        <span className="cap faint">Hors métropole</span>
        {BASES_OUTRE.filter((o) => parBase.get(o.id)?.length).map((o) => (
          <button key={o.id} type="button" className={`chip${base === o.id ? ' on' : ''}`} onClick={() => prendre(o.id)}>
            {o.nom} <span className="mono faint">{parBase.get(o.id)!.length}</span>
          </button>
        ))}
      </div>
      {ici.length > 0 && (
        <div className="esc-liste">
          <span className="cap faint">{nomBase(base)}</span>
          <div className="esc-cartes">
            {ici.map((x, i) => (
              <CarteUnite key={x.id} x={x} on={unite === x.id} i={i} onClick={() => (choisir(x.id), signal('tick'))} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function CarteUnite({ x, on, i, onClick }: { x: Unite; on: boolean; i: number; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`esc-u lock-hover${on ? ' on' : ''}${actif(x) ? '' : ' dort'}`}
      style={{ animationDelay: `${i * 50}ms` }}
      onClick={onClick}
    >
      <span className="mono esc-sig">
        {typeDe(x.type).sigle}
        {!actif(x) && ` · en sommeil${x.fin ? ` depuis ${fr(x.fin)}` : ''}`}
      </span>
      <span className="esc-u-nom">{x.designation}</span>
      <span className="esc-u-av">{x.appareils.map(nomAv).join(' · ') || ' '}</span>
    </button>
  );
}

/* ---------- Organigramme (geste : éclater) ---------- */
const SANS = '__sans-escadre';
function Organigramme({ sommeil, unite, choisir }: { sommeil: boolean; unite: string; choisir: (id: string) => void }) {
  const escadres = ESCADRES.filter((e) => sommeil || actif(e));
  const enfants = (id: string) =>
    UNITES_TOUTES.filter((u) => (sommeil || actif(u)) && (id === SANS ? !u.parent : u.parent === id)).sort((a, b) =>
      (a.numero ?? a.designation).localeCompare(b.numero ?? b.designation, 'fr', { numeric: true }),
    );
  const [ouverte, setOuverte] = useState<string>(PAR_ID.get(unite)?.parent ?? '3e-escadre-de-chasse');
  const kids = enfants(ouverte);
  const tete = ouverte === SANS ? null : PAR_ID.get(ouverte);
  return (
    <div className="org">
      <div className="org-escadres" role="tablist" aria-label="Escadres">
        {escadres.map((e) => (
          <button
            key={e.id}
            type="button"
            role="tab"
            aria-selected={ouverte === e.id}
            className={`org-e lock-hover${ouverte === e.id ? ' on' : ''}${actif(e) ? '' : ' dort'}`}
            onClick={() => (setOuverte(e.id), signal('projeter'))}
          >
            <span className="mono esc-sig">
              {typeDe(e.type).sigle} · {nomBaseCourt(e.base)}
            </span>
            <span className="org-e-nom">{e.designation}</span>
            <span className="mono faint org-e-n">
              {enfants(e.id).length} unité{enfants(e.id).length > 1 ? 's' : ''}
            </span>
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={ouverte === SANS}
          className={`org-e sans lock-hover${ouverte === SANS ? ' on' : ''}`}
          onClick={() => (setOuverte(SANS), signal('projeter'))}
        >
          <span className="mono esc-sig">Sans escadre</span>
          <span className="org-e-nom">Rattachées à leur base</span>
          <span className="mono faint org-e-n">{enfants(SANS).length} unités</span>
        </button>
      </div>
      <div className="org-arbre" key={ouverte}>
        <div className="org-tete">
          <span className="cap accent">{tete ? `${tete.designation} · ${nomBase(tete.base)}` : 'Unités sans escadre active : rattachées à leur base'}</span>
          {tete?.missions[0] && <p className="muted">{tete.missions[0]}</p>}
          {!tete && <p className="muted">Le chiffre après la barre (EC 1/7, EC 3/11, ET 3/61) rappelle une escadre d’origine qui n’est plus active.</p>}
        </div>
        <div className="org-kids" style={{ ['--n' as string]: kids.length }}>
          {kids.map((k, i) => (
            <div key={k.id} className="org-k" style={{ animationDelay: `${120 + i * 90}ms` }}>
              <CarteUnite x={k} on={unite === k.id} i={0} onClick={() => (choisir(k.id), signal('projeter'))} />
              {unite === k.id && (k.escadrilles?.length ?? 0) > 0 && (
                <ul className="org-escs" aria-label="Escadrilles">
                  {k.escadrilles!.map((s, j) => (
                    <li key={s.id} style={{ animationDelay: `${j * 90}ms` }}>
                      <span className="mono">{s.nom}</span>
                      {s.statut === 'incertain' && <span className="esc-verif">à vérifier</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {kids.length === 0 && <p className="muted">Aucune unité affichée pour cette escadre.</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Fiche : lire le nom, puis l'histoire ---------- */
function Fiche({ u, choisir }: { u: Unite; choisir: (id: string) => void }) {
  const morceaux = morceauxDe(u);
  const parent = u.parent ? PAR_ID.get(u.parent) : undefined;
  const soeurs = u.parent ? UNITES_TOUTES.filter((x) => x.id !== u.id && x.parent === u.parent && actif(x)) : [];
  const [esc, setEsc] = useState<string | null>(null);
  const jalons = [...(u.jalons ?? [])].filter((j) => j.statut !== 'incertain').sort((a, b) => a.date.localeCompare(b.date));
  return (
    <HoloPanel kicker="Lire le nom" title={typeDe(u.type).label + (actif(u) ? '' : ' · en sommeil')} from="right">
      {morceaux.length === 0 ? (
        <>
          <p className="esc-tokens">
            <span className="esc-tok entier">{u.designation}</span>
          </p>
          <p className="muted esc-rien">Pas de numéro d’escadre dans cette désignation : rien à décomposer.</p>
        </>
      ) : (
        <>
          <div className="esc-tokens" aria-hidden="true">
            {morceaux.map((m, i) => (
              <span key={i} className={`esc-tok${m.nom ? ' nom' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
                {m.t}
                <sup className="mono">{i + 1}</sup>
              </span>
            ))}
          </div>
          <div className="esc-dec" aria-label={`Décomposition : ${morceaux.map((m) => `${m.t}, ${m.l}`).join(' ; ')}`}>
            {morceaux.map((m, i) => (
              <div key={i} className="esc-m" style={{ animationDelay: `${120 + i * 110}ms` }}>
                <span className="mono esc-m-i">{i + 1}</span>
                <span className={`esc-m-t${m.nom ? ' serif' : ' mono'}`}>{m.t}</span>
                <span className="esc-m-l">{m.l}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <dl className="esc-faits">
        <div>
          <dt className="cap faint">Base</dt>
          <dd>{nomBase(u.base)}</dd>
        </div>
        {u.appareils.length > 0 && (
          <div>
            <dt className="cap faint">Appareils</dt>
            <dd>
              {u.appareils.map((a) => (
                <a key={a} className="chip esc-av" href={`#hangar?appareil=${a}`} title="Ouvrir au Hangar">
                  {nomAv(a)}
                </a>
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
        {u.devise && u.devise.statut !== 'incertain' && (
          <div>
            <dt className="cap faint">Devise</dt>
            <dd className="serif esc-devise">« {u.devise.texte} »</dd>
          </div>
        )}
        {(u.escadrilles?.length ?? 0) > 0 && (
          <div>
            <dt className="cap faint">Escadrilles de tradition</dt>
            <dd>
              {u.escadrilles!.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`chip esc-sq${esc === s.id ? ' on' : ''}`}
                  aria-expanded={esc === s.id}
                  disabled={!s.heritage}
                  onClick={() => setEsc(esc === s.id ? null : s.id)}
                >
                  {s.nom}
                  {s.statut === 'incertain' && <span className="esc-verif">à vérifier</span>}
                </button>
              ))}
            </dd>
            {esc && (
              <p className="esc-herit" key={esc}>
                {u.escadrilles!.find((s) => s.id === esc)?.heritage}
              </p>
            )}
          </div>
        )}
        {jalons.length > 0 && (
          <div>
            <dt className="cap faint">Jalons</dt>
            <dd>
              <ol className="esc-jal">
                {jalons.map((j, i) => (
                  <li key={i}>
                    <span className="mono">{annee(j.date)}</span>
                    <span>{j.texte}</span>
                  </li>
                ))}
              </ol>
            </dd>
          </div>
        )}
        {(parent || soeurs.length > 0) && (
          <div>
            <dt className="cap faint">{parent ? `Même escadre · ${parent.designation}` : 'Même escadre'}</dt>
            <dd>
              {soeurs.map((s) => (
                <button key={s.id} type="button" className="chip" onClick={() => (choisir(s.id), signal('tick'))}>
                  {s.designation}
                </button>
              ))}
            </dd>
          </div>
        )}
      </dl>
      <SourceTag statut={u.statut} sources={sourcesDe(u.sources)} date={u.verifie} />
    </HoloPanel>
  );
}

/* ---------- S'entraîner ---------- */
function Entrainer() {
  const [ex, setEx] = useState<'qsj' | 'ou' | 'rec'>('qsj');
  return (
    <div className="esc-ent">
      <div className="seg mini" role="tablist" aria-label="Exercice" style={{ ['--n' as string]: 3 }}>
        {(
          [
            ['qsj', 'Qui suis-je ?'],
            ['ou', 'Où est-elle basée ?'],
            ['rec', 'Reconstitue l’escadre'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={ex === k} className={ex === k ? 'on' : ''} onClick={() => (setEx(k), signal('tick'))}>
            {l}
          </button>
        ))}
      </div>
      {ex === 'qsj' ? <QuiSuisJe /> : ex === 'ou' ? <OuBasee /> : <Reconstituer />}
    </div>
  );
}

/* « Qui suis-je ? » : indices du plus rare au plus évident (spec esc-qui-suis-je du fil Escadres). */
interface Q {
  u: Unite;
  indices: string[];
  choix: Unite[];
}
const N_Q = 6;
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function indicesDe(u: Unite): string[] {
  // un indice qui contient un mot du nom est écarté (pas masqué : un trou trahirait la réponse)
  const mots = sansAccent(`${u.designation} ${u.nomTradition ?? ''}`)
    .split(/[^a-z]+/)
    .filter((m) => m.length >= 4)
    .map((m) => m.slice(0, Math.max(4, m.length - 2))); // racine : « Cigognes » écarte aussi « Cigogne »
  const propre = (t: string) => !mots.some((m) => sansAccent(t).includes(m));
  const out: string[] = [];
  const esc = (u.escadrilles ?? []).find((s) => s.statut !== 'incertain' && s.heritage && propre(`${s.nom} ${s.heritage}`));
  if (esc) out.push(`Je porte l’escadrille ${esc.nom} : ${esc.heritage}`);
  const jal = (u.jalons ?? []).filter((j) => j.statut !== 'incertain' && propre(j.texte));
  const ancien = jal.find((j) => j.date < '2000');
  if (ancien) out.push(`${annee(ancien.date)} : ${ancien.texte}`);
  const recent = [...jal].reverse().find((j) => j.date >= '2000');
  const rep = (u.reperes ?? []).find(propre);
  if (recent) out.push(`${annee(recent.date)} : ${recent.texte}`);
  else if (rep) out.push(rep);
  out.push(`Basée à ${nomBaseCourt(u.base)}${u.appareils.length ? `, sur ${u.appareils.map(nomAv).join(' et ')}` : ''}.`);
  if (u.numero) out.push(`Mon numéro : ${u.numero}.`);
  return out;
}
const melange = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
function tirer(): Q[] {
  const pool = melange(UNITES_TOUTES.filter((u) => actif(u) && u.rang === 'escadron' && u.statut !== 'incertain' && indicesDe(u).length >= 3)).slice(0, N_Q);
  return pool.map((u) => {
    const meme = melange(UNITES_TOUTES.filter((x) => x.id !== u.id && actif(x) && x.type === u.type));
    const autres = melange(UNITES_TOUTES.filter((x) => x.id !== u.id && actif(x) && x.type !== u.type));
    return { u, indices: indicesDe(u), choix: melange([u, ...[...meme, ...autres].slice(0, 3)]) };
  });
}

function QuiSuisJe() {
  const [qs, setQs] = useState<Q[]>(tirer);
  const [i, setI] = useState(0);
  const [vus, setVus] = useState(1);
  const [rep, setRep] = useState<string | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ issue: Issue; conf: Confiance }[]>([]);
  const [points, setPoints] = useState(0);
  const [fini, setFini] = useState(false);
  const q = qs[i];
  const ok = rep === q?.u.id;
  const gain = ok ? q.indices.length - vus + 1 : 0;

  if (fini)
    return (
      <div className="esc-train">
        <Bilan
          res={res}
          titre={`Qui suis-je ? ${points} points sur ${qs.reduce((n, x) => n + x.indices.length, 0)}`}
          rejouer={() => {
            setQs(tirer());
            setI(0);
            setVus(1);
            setRep(null);
            setConf(null);
            setRes([]);
            setPoints(0);
            setFini(false);
          }}
        />
      </div>
    );

  return (
    <div className="esc-train hg-grid">
      <section className="esc-qsj">
        <span className="cap accent">
          Unité {i + 1} / {N_Q} · moins d’indices, plus de points
        </span>
        <h3 className="serif q-title">Qui suis-je ?</h3>
        <ol className="esc-indices">
          {q.indices.map((t, k) => {
            const pts = q.indices.length - k;
            return (
              <li key={k} className={k < vus ? 'on' : ''}>
                <span className="mono">
                  {pts} pt{pts > 1 ? 's' : ''}
                </span>
                <span>{k < vus || conf ? t : 'Indice verrouillé'}</span>
              </li>
            );
          })}
        </ol>
        {!conf && vus < q.indices.length && (
          <button type="button" className="btn ghost" onClick={() => (setVus(vus + 1), signal('tick'))}>
            Indice suivant (−1 pt)
          </button>
        )}
        <div className="choices esc-choix">
          {q.choix.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={!!conf}
              className={`choice${rep === c.id ? ' picked' : ''}${conf && c.id === q.u.id ? ' ok' : ''}${conf && rep === c.id && c.id !== q.u.id ? ' bad' : ''}`}
              onClick={() => (setRep(c.id), signal('tick'))}
            >
              {c.designation}
            </button>
          ))}
        </div>
      </section>
      <aside className="hg-side">
        {rep && !conf && (
          <HoloPanel kicker="Avant la correction" title="Ta confiance ?" from="right">
            <ConfidencePicker
              value={conf}
              onChange={(c) => {
                setConf(c);
                setRes((r) => [...r, { issue: ok ? 'juste' : 'faux', conf: c }]);
                setPoints((p) => p + gain);
                signal(ok ? 'juste' : 'faux');
              }}
            />
          </HoloPanel>
        )}
        {conf && (
          <Verdict
            issue={ok ? 'juste' : 'faux'}
            playKey={i}
            attendu={q.u.designation}
            ecart={ok ? `+${gain} pt${gain > 1 ? 's' : ''} avec ${vus} indice${vus > 1 ? 's' : ''}` : `Ta réponse : ${PAR_ID.get(rep!)?.designation}`}
            pourquoi={q.u.reperes?.[0] ?? q.u.missions[0] ?? ''}
            source={<SourceTag statut={q.u.statut} sources={sourcesDe(q.u.sources)} date={q.u.verifie} />}
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (i + 1 >= N_Q) setFini(true);
                  else {
                    setI(i + 1);
                    setVus(1);
                    setRep(null);
                    setConf(null);
                  }
                }}
              >
                {i + 1 < N_Q ? 'Unité suivante' : 'Débriefing'}
              </button>
            }
          />
        )}
        {!rep && (
          <HoloPanel kicker="Méthode" title="Rappeler avant de reconnaître" from="right">
            <p className="muted">
              Essaie de nommer l’unité avant de regarder les choix. Un indice de plus coûte un point : c’est le prix de l’aide, pas une punition.
            </p>
          </HoloPanel>
        )}
      </aside>
    </div>
  );
}

/* « Où est-elle basée ? » : pointer la base sur une carte sans nom. */
const N_OU = 6;
const tirerOu = () => melange(UNITES_TOUTES.filter((u) => actif(u) && u.statut !== 'incertain' && BASES.some((b) => b.id === u.base))).slice(0, N_OU);

function OuBasee() {
  const [qs, setQs] = useState<Unite[]>(tirerOu);
  const [i, setI] = useState(0);
  const [choix, setChoix] = useState<string | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ issue: Issue; conf: Confiance }[]>([]);
  const [fini, setFini] = useState(false);
  const u = qs[i];
  const vraie = BASES.find((b) => b.id === u?.base)!;
  const pris = BASES.find((b) => b.id === choix);
  const ok = choix === u?.base;
  const km = pris ? Math.round(Math.hypot(pris.x - vraie.x, pris.y - vraie.y)) : 0;
  const vise = conf ? vraie : pris;

  if (fini)
    return (
      <div className="esc-train">
        <Bilan
          res={res}
          titre="Où est-elle basée ?"
          rejouer={() => {
            setQs(tirerOu());
            setI(0);
            setChoix(null);
            setConf(null);
            setRes([]);
            setFini(false);
          }}
        />
      </div>
    );

  return (
    <div className="esc-train hg-grid">
      <section className="esc-qsj">
        <span className="cap accent">
          Unité {i + 1} / {N_OU} · touche sa base sur la carte
        </span>
        <h3 className="serif q-title esc-cible">{u.designation}</h3>
        <div className="esc-carte">
          <svg
            viewBox="20 0 1200 1060"
            role="group"
            aria-label="Carte des bases : touche celle de l’unité"
            onClick={(e) => {
              // au doigt, la base la plus proche du point touché (moins de 80 km) : une cible de 9 km serait trop petite
              if (conf) return;
              const m = e.currentTarget.getScreenCTM();
              if (!m) return;
              const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
              const proche = BASES.map((b) => ({ b, d: Math.hypot(b.x - pt.x, b.y - pt.y) })).sort((a, z) => a.d - z.d)[0];
              if (proche && proche.d < 80) (setChoix(proche.b.id), signal('lock'));
            }}
          >
            <path d={VOISINS_PATH} className="m-voisins" />
            <path d={FRANCE_PATH} className="m-france" />
            {conf && !ok && pris && <line x1={pris.x} y1={pris.y} x2={vraie.x} y2={vraie.y} className="esc-ecart" />}
            {BASES.map((b) => {
              const etat = conf ? (b.id === vraie.id ? ' vraie' : b.id === choix ? ' fausse' : '') : b.id === choix ? ' on' : '';
              return (
                <g
                  key={b.id}
                  className={`esc-b esc-p${etat}`}
                  role="button"
                  tabIndex={conf ? -1 : 0}
                  aria-label={`Base ${b.num}`}
                  aria-pressed={b.id === choix}
                  onKeyDown={(e) => !conf && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setChoix(b.id))}
                >
                  <circle cx={b.x} cy={b.y} r={26} className="m-hit" />
                  <circle cx={b.x} cy={b.y} r={11} className="esc-dot" />
                </g>
              );
            })}
            {vise && (
              <g key={`${i}-${conf ? 'v' : choix}`} className="esc-lock" transform={`translate(${vise.x} ${vise.y})`} aria-hidden="true">
                {[0, 90, 180, 270].map((a) => (
                  <path key={a} d="M -30 -18 L -30 -30 L -18 -30" transform={`rotate(${a})`} style={{ ['--r' as string]: `${a}deg` }} />
                ))}
                {conf && (
                  <text x={0} y={-42} textAnchor="middle" className="esc-lock-l">
                    {nomBase(vraie.id)}
                  </text>
                )}
              </g>
            )}
          </svg>
        </div>
      </section>
      <aside className="hg-side">
        {choix && !conf && (
          <HoloPanel kicker="Avant la correction" title="Ta confiance ?" from="right">
            <ConfidencePicker
              value={conf}
              onChange={(c) => {
                setConf(c);
                setRes((r) => [...r, { issue: ok ? 'juste' : 'faux', conf: c }]);
                signal(ok ? 'juste' : 'faux');
              }}
            />
          </HoloPanel>
        )}
        {conf && (
          <Verdict
            issue={ok ? 'juste' : 'faux'}
            playKey={i}
            attendu={nomBase(vraie.id)}
            ecart={ok ? 'Bonne base.' : `Tu as touché la ${nomBase(choix!)}, à ${km.toLocaleString('fr-FR')} km.`}
            pourquoi={`${u.designation} : ${u.missions[0] ?? nomBase(u.base)}`}
            source={<SourceTag statut={u.statut} sources={sourcesDe(u.sources)} date={u.verifie} />}
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (i + 1 >= N_OU) setFini(true);
                  else {
                    setI(i + 1);
                    setChoix(null);
                    setConf(null);
                  }
                }}
              >
                {i + 1 < N_OU ? 'Unité suivante' : 'Débriefing'}
              </button>
            }
          />
        )}
        {!choix && (
          <HoloPanel kicker="Méthode" title="Situer avant de nommer" from="right">
            <p className="muted">Aucun nom de base sur la carte : retrouve-la par sa position. Les distances sont mesurées sur la carte en Lambert-93.</p>
          </HoloPanel>
        )}
      </aside>
    </div>
  );
}

/* « Reconstitue l'escadre » : ranger chaque escadron sous son escadre (spec esc-organigramme, mode reconstituer). */
const FAMILLES = {
  chasse: { label: 'Chasse', types: ['chasse'] as TypeU[] },
  transport: { label: 'Transport et ravitaillement', types: ['transport', 'ravitaillement'] as TypeU[] },
};
type Famille = keyof typeof FAMILLES;
function Reconstituer() {
  const [fam, setFam] = useState<Famille>('chasse');
  const [tour, setTour] = useState(0);
  const types = FAMILLES[fam].types;
  // escadrons numérotés et actifs de la famille ; escadres actives qui en portent au moins un
  const pool = useMemo(
    () => melange(UNITES_TOUTES.filter((u) => actif(u) && u.rang === 'escadron' && u.numero && types.includes(u.type))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fam, tour],
  );
  const colonnes = [...ESCADRES.filter((e) => actif(e) && pool.some((u) => u.parent === e.id)).map((e) => e.id), SANS];
  const [place, setPlace] = useState<Record<string, string>>({});
  const [arme, setArme] = useState<string | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const bonne = (u: Unite) => u.parent ?? SANS;
  const libre = pool.filter((u) => !place[u.id]);
  const justes = pool.filter((u) => place[u.id] === bonne(u)).length;
  const fini = libre.length === 0;
  const recommencer = (f: Famille = fam) => (setFam(f), setTour((t) => t + 1), setPlace({}), setArme(null), setConf(null));
  const poser = (col: string) => {
    if (!arme || conf) return;
    setPlace((p) => ({ ...p, [arme]: col }));
    setArme(null);
    signal('lock');
  };
  const titreCol = (c: string) =>
    c === SANS ? 'Sans escadre · rattachés à leur base' : `${PAR_ID.get(c)!.designation} · ${nomBaseCourt(PAR_ID.get(c)!.base)}`;
  return (
    <div className="esc-train hg-grid">
      <section className="esc-rec">
        <div className="esc-sous">
          <span className="cap accent">Touche un escadron, puis son escadre</span>
          <div className="hg-familles">
            {(Object.keys(FAMILLES) as Famille[]).map((f) => (
              <button key={f} type="button" className={`chip${fam === f ? ' on' : ''}`} onClick={() => recommencer(f)}>
                {FAMILLES[f].label}
              </button>
            ))}
          </div>
        </div>
        <div className="esc-plateau" aria-label="Escadrons à ranger">
          {libre.map((u) => (
            <button
              key={u.id}
              type="button"
              className={`esc-jeton${arme === u.id ? ' arme' : ''}`}
              aria-pressed={arme === u.id}
              onClick={() => (setArme(arme === u.id ? null : u.id), signal('tick'))}
            >
              <span className="esc-u-nom">{u.designation}</span>
              <span className="esc-u-av">{u.appareils.map(nomAv).join(' · ')}</span>
            </button>
          ))}
          {fini && !conf && <p className="muted">Tout est rangé. Ta confiance, puis la correction.</p>}
        </div>
        <div className="esc-cols">
          {colonnes.map((c) => (
            <div
              key={c}
              role="button"
              tabIndex={arme ? 0 : -1}
              className={`esc-col${arme ? ' cible' : ''}${c === SANS ? ' sans' : ''}`}
              onClick={() => poser(c)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), poser(c))}
            >
              <span className="cap faint">{titreCol(c)}</span>
              {pool
                .filter((u) => place[u.id] === c)
                .map((u) => {
                  const etat = conf ? (bonne(u) === c ? ' ok' : ' bad') : '';
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className={`esc-jeton pose${etat}`}
                      disabled={!!conf}
                      onClick={(e) => {
                        // un escadron armé se pose dans la colonne, même si on touche un jeton déjà posé
                        e.stopPropagation();
                        if (arme) poser(c);
                        else setPlace((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== u.id)));
                      }}
                      title={conf ? undefined : 'Retirer'}
                    >
                      <span className="esc-u-nom">{u.designation}</span>
                      {conf && bonne(u) !== c && <span className="esc-u-av">→ {bonne(u) === SANS ? 'sans escadre' : PAR_ID.get(bonne(u))!.designation}</span>}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </section>
      <aside className="hg-side">
        {fini && !conf && (
          <HoloPanel kicker="Avant la correction" title="Ta confiance ?" from="right">
            <ConfidencePicker value={conf} onChange={(c) => (setConf(c), signal(justes === pool.length ? 'juste' : 'faux'))} />
          </HoloPanel>
        )}
        {conf && (
          <Verdict
            issue={justes === pool.length ? 'juste' : 'faux'}
            playKey={tour}
            attendu={`${justes} / ${pool.length} bien rangés`}
            ecart={justes === pool.length ? 'Ordre de bataille complet.' : 'Les escadrons mal rangés indiquent leur vraie place.'}
            pourquoi="Le chiffre après la barre donne l’escadre d’origine. Il ne suffit pas toujours : sans escadre active (EC 1/7, EC 3/11, ET 3/61), l’unité est rattachée à sa base."
            source={<SourceTag statut="secondaire" sources={sourcesDe(['ep-synthese-aae-2025'])} date={pool[0]?.verifie ?? ''} />}
            actions={
              <button type="button" className="btn" onClick={() => recommencer()}>
                Rejouer
              </button>
            }
          />
        )}
        {!fini && (
          <HoloPanel kicker="Méthode" title="Ranger, c’est comprendre" from="right">
            <p className="muted">
              Une escadre regroupe des escadrons sur une base. Retire un escadron posé en le touchant. La case « sans escadre » existe toujours : certaines
              unités n’en ont pas.
            </p>
          </HoloPanel>
        )}
      </aside>
    </div>
  );
}
