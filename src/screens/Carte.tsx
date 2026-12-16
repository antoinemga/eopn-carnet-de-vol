import { useMemo, useState } from 'react';
import { MapView } from '../components/MapView';
import { SkillChips, SkillTable } from '../components/Skills';
import { useCarnet } from '../engine/carnet';
import { CARTE_ALL, CARTE_SKILLS, nomBase, type CarteSkill } from '../gen/carte';
import { BASES, type BaseAerienne } from '../geo/carte-data';
import { Grandeur, MemoUnites } from '../components/Grandeur';
import { useContexteJarvis } from '../jarvis/contexte';
import { KM_PAR_NM, distanceNm, rose, routeVraie } from '../geo/nav';
import { fmtNum } from '../lib/day';
import { UnitesListe, unitesDe } from '../components/Unites';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { FreeRun } from './FreeRun';
import { consumeParam } from '../lib/router';
import './calcul.css';
import './carte.css';

import { TableMission } from './TableMission';

export function Carte() {
  const { mode } = useCarnet();
  const quiz = mode === 'entrainer';
  const [run, setRun] = useState<{ skills: CarteSkill[]; budget: number } | null>(() => {
    const t = consumeParam('train');
    return t && t in CARTE_SKILLS ? { skills: [t as CarteSkill], budget: 10 } : null;
  });
  if (run) return <FreeRun kind="carte" skills={run.skills} budget={run.budget} route="carte" onExit={() => setRun(null)} />;
  return (
    <Shell
      route="carte"
      hint={
        quiz
          ? 'Place les bases, reconnais-les, puis calcule distance, route et temps de vol entre deux terrains.'
          : 'Touche une base pour ouvrir sa fiche, puis une deuxième pour mesurer la route entre les deux.'
      }
    >
      {quiz ? <Entrainer onRun={setRun} /> : <Decouvrir />}
    </Shell>
  );
}

// ---------- Découvrir ----------

function Decouvrir() {
  const [vue, setVue] = useState<'carte' | 'table'>('carte');
  return (
    <>
      <div className="vue-switch-wrap">
        <div className="hudv-seg vue-switch" role="tablist" aria-label="Vue">
          <button type="button" role="tab" aria-selected={vue === 'carte'} className={vue === 'carte' ? 'on' : ''} onClick={() => setVue('carte')}>
            Carte et fiches
          </button>
          <button type="button" role="tab" aria-selected={vue === 'table'} className={vue === 'table' ? 'on' : ''} onClick={() => setVue('table')}>
            Table de mission 3D
          </button>
        </div>
      </div>
      {vue === 'carte' ? (
        <Explorer />
      ) : (
        <div className="tm-wrap">
          <TableMission />
        </div>
      )}
    </>
  );
}

const SORTED = [...BASES].sort((a, b) => +a.num - +b.num);
const km = (a: BaseAerienne, b: BaseAerienne) => distanceNm(a, b) * KM_PAR_NM;
const cap3 = (x: number) => `${String(((Math.round(x) % 360) + 360) % 360).padStart(3, '0')}°`;

function dms(v: number, pos: string, neg: string): string {
  const a = Math.abs(v);
  let d = Math.floor(a);
  let m = Math.round((a - d) * 60);
  if (m === 60) {
    d += 1;
    m = 0;
  }
  return `${d}° ${String(m).padStart(2, '0')}′ ${v >= 0 ? pos : neg}`;
}

/** Écart entre le haut de la carte (nord du quadrillage Lambert-93) et le nord vrai, en degrés. */
const convergence = (lon: number) => 0.7256 * (lon - 3);

/** Minutes de vol, arrondies, à une vitesse donnée en nœuds. */
const minutes = (nm: number, kt: number) => Math.round((nm / kt) * 60);

function Explorer() {
  const [sel, setSel] = useState<string[]>(['ba118']);

  const pick = (b: BaseAerienne) => {
    setSel((s) => {
      if (s.includes(b.id)) return s.filter((x) => x !== b.id);
      if (s.length >= 2) return [b.id];
      return [...s, b.id];
    });
  };

  const a = BASES.find((b) => b.id === sel[0]);
  const b = BASES.find((x) => x.id === sel[1]);
  useContexteJarvis(
    a && b
      ? {
          sujet: `la route ${a.nom} → ${b.nom} sur la carte de navigation`,
          faits: `Distance orthodromique ${Math.round(distanceNm(a, b))} NM (${Math.round(km(a, b))} km). Route vraie au départ ${cap3(routeVraie(a, b))}, retour ${cap3(routeVraie(b, a))}. Temps à 300 kt : ${minutes(distanceNm(a, b), 300)} min. Calculs de l’appli sur les coordonnées OurAirports (domaine public).`,
        }
      : a
        ? {
            sujet: `la base aérienne ${a.num} ${a.nom} (${a.oaci}) sur la carte`,
            faits: `BA ${a.num} ${a.nom}, code OACI ${a.oaci}, latitude ${dms(a.lat, 'N', 'S')}, longitude ${dms(a.lon, 'E', 'O')}. Unités stationnées selon l’appli : ${unitesDe(a.id).map((u) => u.designation).join(', ') || 'aucune listée'}. Numéros et noms : carte d’implantation officielle de l’AAE (2021), recoupée en 2026.`,
          }
        : { sujet: 'la carte des bases aériennes de métropole', faits: `${BASES.length} bases aériennes en métropole, carte en projection Lambert-93.` },
  );

  return (
    <div className="carte-explore">
      <section className="carte-stage">
        <MapView selected={sel} route={a && b ? [a.id, b.id] : undefined} onBase={pick} tags={false} />
        <p className="carte-legend mono muted">
          LAMBERT-93 · QUADRILLAGE 100 KM · {BASES.length} BASES AÉRIENNES EN MÉTROPOLE
        </p>
      </section>

      <aside className="carte-side">
        {a && b ? <Mesure a={a} b={b} onSwap={() => setSel([b.id, a.id])} onClear={() => setSel([])} /> : a ? <Fiche base={a} /> : <Vide />}

        <div className="panel carte-index rise d2">
          <span className="mono accent info-kick">LES {BASES.length} BASES</span>
          <ul>
            {SORTED.map((x) => (
              <li key={x.id}>
                <button type="button" className={`carte-row${sel.includes(x.id) ? ' on' : ''}`} aria-pressed={sel.includes(x.id)} onClick={() => pick(x)}>
                  <span className="mono carte-row-num">{x.num}</span>
                  <span className="carte-row-nom">{x.nom}</span>
                  <span className="mono faint carte-row-oaci">{x.oaci}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel carte-unites rise d3">
          <span className="mono accent info-kick">LES UNITÉS DE LA CARTE</span>
          <p className="info-text">Touche une valeur soulignée en pointillé, partout dans l’appli, pour revoir sa conversion et le calcul de tête.</p>
          <MemoUnites unites={['NM', 'kt', 'ft']} />
        </div>
        <p className="sim-note">
          Numéros et noms : carte d’implantation officielle de l’armée de l’Air et de l’Espace (2021), recoupée en 2026. Positions : OurAirports, domaine public.
        </p>
      </aside>
    </div>
  );
}

function Vide() {
  return (
    <div className="panel info-box rise d1">
      <span className="mono accent info-kick">AUCUNE BASE CHOISIE</span>
      <span className="serif info-h">Touche une base</span>
      <p className="info-text">Sur la carte ou dans la liste. Une deuxième base trace la route et calcule distance, route vraie et temps de vol.</p>
    </div>
  );
}

function Fiche({ base }: { base: BaseAerienne }) {
  const near = useMemo(
    () =>
      BASES.filter((x) => x.id !== base.id)
        .sort((p, q) => km(base, p) - km(base, q))
        .slice(0, 3),
    [base],
  );
  return (
    <div className="panel info-box carte-fiche rise d1" key={base.id}>
      <span className="mono accent info-kick">BASE AÉRIENNE · {base.oaci}</span>
      <div className="carte-fiche-head">
        <span className="serif carte-num">{base.num}</span>
        <span className="serif info-h">{base.nom}</span>
      </div>
      <dl className="carte-dl mono">
        <div>
          <dt>LATITUDE</dt>
          <dd>{dms(base.lat, 'N', 'S')}</dd>
        </div>
        <div>
          <dt>LONGITUDE</dt>
          <dd>{dms(base.lon, 'E', 'O')}</dd>
        </div>
        <div>
          <dt>CODE OACI</dt>
          <dd>{base.oaci}</dd>
        </div>
      </dl>
      {unitesDe(base.id).length > 0 && (
        <>
          <span className="mono muted carte-sub">UNITÉS STATIONNÉES</span>
          <UnitesListe base={base.id} detail={false} />
        </>
      )}
      <span className="mono muted carte-sub">BASES LES PLUS PROCHES</span>
      <ul className="carte-near">
        {near.map((n) => {
          const d = distanceNm(base, n);
          return (
            <li key={n.id}>
              <span>{nomBase(n)}</span>
              <span className="mono">
                <Grandeur v={Math.round(d)} u="NM" /> · {cap3(routeVraie(base, n))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="info-tip">Touche une deuxième base pour mesurer la route.</p>
    </div>
  );
}

function Mesure({ a, b, onSwap, onClear }: { a: BaseAerienne; b: BaseAerienne; onSwap: () => void; onClear: () => void }) {
  const nm = distanceNm(a, b);
  const c = routeVraie(a, b);
  const back = routeVraie(b, a);
  const conv = convergence(a.lon);
  return (
    <div className="panel info-box carte-mesure rise d1" key={a.id + b.id}>
      <span className="mono accent info-kick">NAVIGATION · ORTHODROMIE</span>
      <div className="carte-leg">
        <span className="serif info-h">{a.nom}</span>
        <Icon d={ICON_PATHS.fleche} size={18} />
        <span className="serif info-h">{b.nom}</span>
      </div>
      <div className="carte-big">
        <div>
          <span className="serif carte-big-v">{fmtNum(Math.round(nm))}</span>
          <span className="cap muted">
            <Grandeur v={Math.round(nm)} u="NM" conv={false}>
              NM
            </Grandeur>{' '}
            · {fmtNum(Math.round(nm * KM_PAR_NM))} km
          </span>
        </div>
        <div>
          <span className="serif carte-big-v">{cap3(c)}</span>
          <span className="cap muted">Route vraie {rose(c).replace(/^(au|à l')\s?/, '')}</span>
        </div>
      </div>
      <dl className="carte-dl mono">
        <div>
          <dt>RETOUR</dt>
          <dd>{cap3(back)}</dd>
        </div>
        <div>
          <dt>
            À <Grandeur v={300} u="kt">300 KT</Grandeur>
          </dt>
          <dd>{minutes(nm, 300)} min</dd>
        </div>
        <div>
          <dt>
            À <Grandeur v={450} u="kt">450 KT</Grandeur>
          </dt>
          <dd>{minutes(nm, 450)} min</dd>
        </div>
      </dl>
      <p className="info-tip">
        Méthode : à <Grandeur v={300} u="kt">300 kt</Grandeur> on parcourt 5 NM par minute (300 ÷ 60), donc {fmtNum(Math.round(nm))} ÷ 5 ≈ {minutes(nm, 300)} min. Le retour diffère de l’aller ± 180° de
        {Math.abs(((back - c + 540) % 360) - 180) >= 1 ? ' quelques degrés : sur une sphère, la route vraie tourne le long du grand cercle.' : ' moins d’un degré ici.'}
      </p>
      <p className="info-tip">
        Le haut de cette carte n’est le nord vrai que sur le méridien 3° E. Au départ de {a.nom}, il en est décalé de {fmtNum(Math.abs(conv), 1)}° : mesurer au
        rapporteur sur la carte donnerait environ {cap3(c - conv)}.
      </p>
      <div className="presets">
        <button type="button" className="preset" onClick={onSwap}>
          Inverser
        </button>
        <button type="button" className="preset" onClick={onClear}>
          Effacer
        </button>
      </div>
    </div>
  );
}

// ---------- S'entraîner ----------

function Entrainer({ onRun }: { onRun: (r: { skills: CarteSkill[]; budget: number }) => void }) {
  const { etats } = useCarnet();
  const [skill, setSkill] = useState<string | null>(null);
  const [n, setN] = useState(10);
  const opts = CARTE_ALL.map((s) => ({ id: s, name: CARTE_SKILLS[s].name }));
  return (
    <div className="page">
      <div className="launch-grid">
        <section className="launch panel rise d1">
          <span className="mono accent launch-eopn">EOPN-001 · 012 · 019 · CULTURE DU TERRAIN ET CALCUL EN SITUATION</span>
          <h2 className="serif launch-h">Navigation</h2>
          <p className="launch-p">
            Place une base sans aide, reconnais-la parmi ses voisines, puis calcule distance, route et temps de vol entre deux terrains. Aux échelons hauts, les points des
            bases disparaissent et les leurres se rapprochent.
          </p>
          <SkillChips options={opts} value={skill} onChange={setSkill} />
          <div className="launch-row">
            <div className="duree seg" role="radiogroup" aria-label="Nombre de questions">
              {[6, 10, 14].map((v) => (
                <button key={v} type="button" role="radio" aria-checked={v === n} className={`duree-b${v === n ? ' on' : ''}`} onClick={() => setN(v)}>
                  {v}
                  <span>QUESTIONS</span>
                </button>
              ))}
            </div>
            <button type="button" className="btn" onClick={() => onRun({ skills: skill ? [skill as CarteSkill] : CARTE_ALL, budget: n })}>
              Lancer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2">
          <span className="mono accent launch-eopn">MÉTHODE</span>
          <h2 className="serif launch-h">Les repères</h2>
          <ol className="howto">
            <li>
              <b>Distance :</b> en NM, le mille nautique (nautical mile) : 1 NM = 1 852 m, une minute d’arc de latitude, donc 60 NM par degré. NM → km : double, puis
              retire 15 % (× 1,85). km → NM : divise par 2, puis ajoute 8 % (× 0,54). La barre d’échelle mesure 100 NM, soit 185 km.
            </li>
            <li>
              <b>Route :</b> nord 000°, est 090°, sud 180°, ouest 270°. Situe d’abord le quadrant, puis affine. Le retour, c’est l’aller ± 180°.
            </li>
            <li>
              <b>Temps :</b> en kt, le nœud (knot) : 1 kt = 1 NM par heure = 1,852 km/h. La vitesse en kt divisée par 60 donne des NM par minute : à 360 kt (667 km/h),
              6 NM par minute.
            </li>
            <li>
              <b>Carburant :</b> minutes de vol × consommation par minute. Vérifie l’ordre de grandeur avant de choisir.
            </li>
          </ol>
        </section>
      </div>
      <details className="prep-comp rise d3">
        <summary>
          <span className="cap">Détail par compétence</span>
          <span className="mono faint">Échelon de 1 à 5, réglé pour viser environ 80 % de réussite</span>
        </summary>
        <div className="table-wrap">
        <SkillTable etat={etats.carte} options={opts} eopn={(id) => CARTE_SKILLS[id as CarteSkill].eopn.join(' · ')} />
      </div>
      </details>
    </div>
  );
}
