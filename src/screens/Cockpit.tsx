import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Grandeur } from '../components/Grandeur';
import { RichText } from '../components/RichText';
import { FICHES, SOURCE_FICHES } from '../instruments/fiches';
import { brut, useContexteJarvis } from '../jarvis/contexte';
import { SkillChips, SkillTable } from '../components/Skills';
import { useCarnet } from '../engine/carnet';
import { INST_ALL } from '../engine/mission';
import { INST_SKILLS, fmtAlt, pad3, turnRate, type FlightState, type InstSkill } from '../gen/instruments';
import type { GaugeKind } from '../instruments/Gauge';
import { INFO } from '../instruments/geometry';
import { Panel } from '../instruments/Panel';
import { PANNES_SKILL } from '../gen/pannes';
import { PannesRun } from './Pannes';
import { Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { FreeRun } from './FreeRun';
import { AttitudeRun } from './Attitude';
import { ATTITUDE_SKILL } from '../gen/attitude';
import { consumeParam } from '../lib/router';
import { REGISTRE } from '../content/registry';
import { Vue3D } from '../instruments/Exterieur';
import { CREDIT } from '../gen/rafale-b';
import { HudVue } from './HudVue';
import { PilotageRun } from './Pilotage';
import { PILOTAGE_SKILL } from '../gen/pilotage';
import { BanqueDomaine, LeconsDomaine } from '../components/ContenuDomaine';
import { BanqueRun, LeconRun } from './Labo';
import './calcul.css';
import './cockpit.css';

const BANK_MAX = 45; // inclinaison maximale commandée au manche, en degrés
const PITCH_MAX = 15; // assiette maximale commandée, en degrés

interface Sim extends FlightState {
  tb: number; // inclinaison visée
  tp: number; // assiette visée
  power: number; // manette des gaz, 0 à 100 %
}

const START: Sim = { alt: 3500, spd: 140, hdg: 270, vs: 0, bank: 0, pitch: 0, tb: 0, tp: 0, power: 55 };

/** Un pas de simulation simplifiée : de quoi voir chaque cadran réagir de façon cohérente. */
function step(s: Sim, dt: number): Sim {
  const bank = s.bank + Math.max(-30 * dt, Math.min(30 * dt, s.tb - s.bank));
  const pitch = s.pitch + Math.max(-8 * dt, Math.min(8 * dt, s.tp - s.pitch));
  const spdT = Math.max(45, Math.min(215, 60 + s.power * 1.6 - pitch * 4));
  const spd = s.spd + (spdT - s.spd) * 0.5 * dt;
  const vs = spd * 101.27 * Math.sin((pitch * Math.PI) / 180);
  const alt = Math.max(0, Math.min(25000, s.alt + (vs * dt) / 60));
  const hdg = (((s.hdg + turnRate(bank, spd) * dt) % 360) + 360) % 360;
  return { ...s, bank, pitch, spd, vs, alt, hdg };
}

export function Cockpit() {
  const { mode } = useCarnet();
  const quiz = mode === 'entrainer';
  // Lien profond ?train= : générateur de cadrans, attitude inverse, pilotage tête haute ou banque de contenu.
  const [train] = useState(() => consumeParam('train'));
  const [run, setRun] = useState<{ skills: InstSkill[]; budget: number } | null>(() => (train && train in INST_SKILLS ? { skills: [train as InstSkill], budget: 10 } : null));
  const [att, setAtt] = useState(() => train === ATTITUDE_SKILL);
  const [pil, setPil] = useState(() => train === PILOTAGE_SKILL);
  const [pan, setPan] = useState(() => train === PANNES_SKILL);
  const [banque, setBanque] = useState<string[] | null>(() => (train && REGISTRE.competences.has(train) ? [train] : null));
  const [lecon, setLecon] = useState<string | null>(() => {
    const l = consumeParam('lecon');
    return l && REGISTRE.lecons.has(l) ? l : null;
  });
  if (att) return <AttitudeRun route="cockpit" onExit={() => setAtt(false)} />;
  if (pil) return <PilotageRun route="cockpit" onExit={() => setPil(false)} />;
  if (pan) return <PannesRun route="cockpit" onExit={() => setPan(false)} />;
  if (run) return <FreeRun kind="cadrans" skills={run.skills} budget={run.budget} route="cockpit" onExit={() => setRun(null)} />;
  if (banque) return <BanqueRun competences={banque} route="cockpit" onExit={() => setBanque(null)} />;
  if (lecon) return <LeconRun id={lecon} route="cockpit" onExit={() => setLecon(null)} />;
  return (
    <Shell
      route="cockpit"
      hint={
        quiz
          ? 'Lis le cadran indiqué et choisis la bonne valeur, le plus vite possible.'
          : 'Prends le manche : les six cadrans réagissent comme en vol. Touche un cadran pour l’expliquer.'
      }
    >
      {quiz ? (
        <Entrainer onRun={setRun} onAttitude={() => setAtt(true)} onPilotage={() => setPil(true)} onPannes={() => setPan(true)} onBanque={setBanque} />
      ) : (
        <>
          <Decouvrir />
          <div className="page">
            <LeconsDomaine domaines={['instruments']} titre="Leçons des cadrans" caption="Comment ils marchent, comment ils mentent, comment les lire" onLecon={setLecon} />
          </div>
        </>
      )}
    </Shell>
  );
}

function Decouvrir() {
  const [vue, setVue] = useState<'planche' | 'hud'>('planche');
  return (
    <>
      <div className="vue-switch-wrap">
        <div className="hudv-seg vue-switch" role="tablist" aria-label="Instrument">
          <button type="button" role="tab" aria-selected={vue === 'planche'} className={vue === 'planche' ? 'on' : ''} onClick={() => setVue('planche')}>
            Planche de bord
          </button>
          <button type="button" role="tab" aria-selected={vue === 'hud'} className={vue === 'hud' ? 'on' : ''} onClick={() => setVue('hud')}>
            Collimateur tête haute
          </button>
        </div>
      </div>
      {vue === 'planche' ? <Explorer /> : <div className="hudv-wrap"><HudVue /></div>}
    </>
  );
}

function Explorer() {
  const [sim, setSim] = useState<Sim>(START);
  const [sel, setSel] = useState<GaugeKind>('ai');
  const [knob, setKnob] = useState({ x: 0.5, y: 0.5 });
  const simRef = useRef(sim);
  const drag = useRef(false);

  useEffect(() => {
    let last = performance.now();
    let raf = 0;
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      simRef.current = step(simRef.current, dt);
      acc += dt;
      if (acc >= 0.04) {
        acc = 0;
        setSim(simRef.current); // environ 25 images par seconde suffisent aux aiguilles
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const command = useCallback((p: Partial<Sim>, k?: { x: number; y: number }) => {
    simRef.current = { ...simRef.current, ...p };
    if (k) setKnob(k);
  }, []);

  const setFromXY = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(1, x));
    const cy = Math.max(0, Math.min(1, y));
    command({ tb: Math.round((cx - 0.5) * 2 * BANK_MAX), tp: Math.round((cy - 0.5) * 2 * PITCH_MAX) }, { x: cx, y: cy });
  };
  const padSet = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setFromXY((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = 0.05;
    const m: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    setFromXY(knob.x + v[0], knob.y + v[1]);
  };

  const stdBank = Math.round((Math.atan((3 * sim.spd) / 1091) * 180) / Math.PI);
  const info = INFO[sel];
  const presets = [
    { label: 'À plat', act: () => command({ tb: 0, tp: 0 }, { x: 0.5, y: 0.5 }) },
    { label: 'Virage standard', act: () => command({ tb: stdBank, tp: 1 }, { x: 0.5 + stdBank / (2 * BANK_MAX), y: 0.5 + 1 / (2 * PITCH_MAX) }) },
    { label: 'Montée', act: () => command({ tb: 0, tp: 8, power: 85 }, { x: 0.5, y: 0.5 + 8 / (2 * PITCH_MAX) }) },
    { label: 'Descente', act: () => command({ tb: 0, tp: -4, power: 35 }, { x: 0.5, y: 0.5 - 4 / (2 * PITCH_MAX) }) },
  ];

  return (
    <div className="cockpit">
      <section className="cockpit-panel">
        <Panel st={sim} selected={sel} onSelect={setSel} animate={false} />
        <dl className="readout mono" aria-live="off">
          <div>
            <dt>ALTITUDE</dt>
            <dd>
              <Grandeur v={Math.round(sim.alt / 10) * 10} u="ft">{fmtAlt(Math.round(sim.alt / 10) * 10)}</Grandeur>
            </dd>
          </div>
          <div>
            <dt>VITESSE</dt>
            <dd>
              <Grandeur v={Math.round(sim.spd)} u="kt" />
            </dd>
          </div>
          <div>
            <dt>CAP</dt>
            <dd>{pad3(sim.hdg)}</dd>
          </div>
          <div>
            <dt>VARIO</dt>
            <dd>
              {sim.vs >= 0 ? '+' : '−'}
              <Grandeur v={Math.abs(Math.round(sim.vs / 10) * 10)} u="ft/min" />
            </dd>
          </div>
          <div>
            <dt>INCLINAISON</dt>
            <dd>{Math.abs(Math.round(sim.bank))}° {Math.round(sim.bank) === 0 ? '' : sim.bank > 0 ? 'D' : 'G'}</dd>
          </div>
        </dl>
        <figure className="panel ext-box rise d2">
          <figcaption className="ext-cap">
            <span className="mono accent">VUE EXTÉRIEURE · RAFALE B</span>
            <span className="mono muted">L’AVION PENCHE, L’HORIZON DU CADRAN PENCHE À L’INVERSE</span>
          </figcaption>
          <Vue3D st={sim} azimut={sim.hdg + 22} site={16} compact />
          <span className="mono muted ext-credit">{CREDIT.toUpperCase()}</span>
        </figure>
      </section>

      <aside className="cockpit-side">
        <div className="panel stick-box rise d1">
          <div className="stick-head">
            <span className="serif stick-h">Prends le manche</span>
            <span className="mono muted stick-tip">GLISSE DANS LE CARRÉ</span>
          </div>
          <div
            className="pad"
            role="slider"
            tabIndex={0}
            aria-label="Manche : inclinaison et assiette. Flèches du clavier pour piloter."
            aria-valuetext={`Inclinaison ${Math.round(sim.tb)}°, assiette ${Math.round(sim.tp)}°`}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* pointeur déjà relâché */
              }
              drag.current = true;
              padSet(e);
            }}
            onPointerMove={(e) => drag.current && padSet(e)}
            onPointerUp={() => (drag.current = false)}
            onPointerCancel={() => (drag.current = false)}
          >
            <svg aria-hidden="true" viewBox="0 0 360 210" preserveAspectRatio="none" className="pad-grid">
              <path d="M180 0 V210 M0 105 H360" strokeDasharray="4 5" />
              <ellipse cx="180" cy="105" rx="70" ry="50" />
            </svg>
            <span className="mono pad-l top">PIQUER</span>
            <span className="mono pad-l bottom">CABRER</span>
            <span className="mono pad-l left">GAUCHE</span>
            <span className="mono pad-l right">DROITE</span>
            <span className="knob" style={{ left: `${knob.x * 100}%`, top: `${knob.y * 100}%` }} />
          </div>
          <label className="throttle mono">
            <span className="throttle-top">
              <span>MANETTE DES GAZ</span>
              <span className="throttle-v">{Math.round(sim.power)} %</span>
            </span>
            <input type="range" min={0} max={100} value={Math.round(simRef.current.power)} onChange={(e) => command({ power: +e.target.value })} aria-label="Manette des gaz" />
          </label>
          <div className="presets">
            {presets.map((p) => (
              <button key={p.label} type="button" className="preset" onClick={p.act}>
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <FicheCadran key={sel} sel={sel} name={info.name} tip={info.tip} sim={sim} stdBank={stdBank} />
        <p className="sim-note">Simulation simplifiée, pensée pour apprendre à lire les cadrans : elle ne reproduit pas les performances d’un avion précis.</p>
      </aside>
    </div>
  );
}

/** La fiche du cadran touché : lecture en direct de la simulation, puis principe, lecture, pièges et pannes. */
function FicheCadran({ sel, name, tip, sim, stdBank }: { sel: string; name: string; tip: string; sim: FlightState; stdBank: number }) {
  const f = FICHES[sel];
  const [k, setK] = useState(0);
  useContexteJarvis(
    f
      ? {
          sujet: `la fiche de l’instrument « ${name} » dans le Cockpit (simulation de cadrans d’avion léger)`,
          faits: [f.role, ...f.sections.map((x) => `${x.titre} : ${brut(x.texte)}`), `Astuce : ${tip}`, `Source : ${SOURCE_FICHES}`].join('\n'),
        }
      : null,
  );
  if (!f) return null;
  const sec = f.sections[Math.min(k, f.sections.length - 1)];
  return (
    <div className="panel info-box fc rise d2">
      <span className="mono accent info-kick">TOUCHE UN CADRAN POUR L’EXPLIQUER</span>
      <span className="serif info-h">{name}</span>
      <p className="info-text fc-role">{f.role}</p>
      <p className="fc-direct" aria-live="off">
        <span className="mono">EN DIRECT</span>
        {f.direct(sim)}
        {sel === 'tc' && ` À ${Math.round(sim.spd)} kt, le taux standard demande environ ${stdBank}° d’inclinaison.`}
      </p>
      <div className="fc-tabs" role="tablist" aria-label={`En savoir plus : ${name}`}>
        {f.sections.map((x, i) => (
          <button key={x.titre} type="button" role="tab" aria-selected={i === k} className={`fc-tab${i === k ? ' on' : ''}`} onClick={() => setK(i)}>
            {x.titre}
          </button>
        ))}
      </div>
      <p className="info-text fc-text" role="tabpanel">
        <RichText text={sec.texte} />
      </p>
      <p className="info-tip">{tip}</p>
      <p className="fc-src mono">{SOURCE_FICHES}</p>
    </div>
  );
}

function Entrainer({ onRun, onAttitude, onPilotage, onPannes, onBanque }: { onRun: (r: { skills: InstSkill[]; budget: number }) => void; onAttitude: () => void; onPilotage: () => void; onPannes: () => void; onBanque: (c: string[]) => void }) {
  const { etats } = useCarnet();
  const [skill, setSkill] = useState<string | null>(null);
  const [n, setN] = useState(10);
  return (
    <div className="page">
      <div className="launch-grid">
        <section className="launch panel rise d1">
          <span className="mono accent launch-eopn">EOPN-010 · EOPN-011 · CSSA, LECTURE D’INSTRUMENTS</span>
          <h2 className="serif launch-h">Lecture rapide</h2>
          <p className="launch-p">
            Un cadran s’allume sur la planche : lis-le et choisis la bonne valeur. Le temps conseillé raccourcit à mesure que ton échelon monte, et les altitudes
            grimpent jusqu’au niveau de croisière.
          </p>
          <SkillChips options={INST_ALL.map((s) => ({ id: s, name: INST_SKILLS[s].name }))} value={skill} onChange={setSkill} />
          <div className="launch-row">
            <div className="duree seg" role="radiogroup" aria-label="Nombre de lectures">
              {[6, 10, 14].map((v) => (
                <button key={v} type="button" role="radio" aria-checked={v === n} className={`duree-b${v === n ? ' on' : ''}`} onClick={() => setN(v)}>
                  {v}
                  <span>LECTURES</span>
                </button>
              ))}
            </div>
            <button type="button" className="btn" onClick={() => onRun({ skills: skill ? [skill as InstSkill] : INST_ALL, budget: n })}>
              Lancer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2">
          <span className="mono accent launch-eopn">EOPN-010 · GÉNÉRATEUR · ÉCH. {Math.floor(etats.banque.skills[ATTITUDE_SKILL]?.echelon ?? 1)}</span>
          <h2 className="serif launch-h">Attitude inverse</h2>
          <p className="launch-p">
            Un Rafale B vu de l’extérieur, quatre tableaux de bord : un seul lui correspond. Inclinaison, puis assiette, cap et variomètre ; à l’échelon 5, une vue 3/4 arrière. Le piège
            classique : l’horizon artificiel penche à l’inverse de l’avion.
          </p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={onAttitude}>
              Lancer 10 avions
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2">
          <span className="mono accent launch-eopn">EOPN-015 · EOPN-010 · GÉNÉRATEUR · ÉCH. {Math.floor(etats.banque.skills[PILOTAGE_SKILL]?.echelon ?? 1)}</span>
          <h2 className="serif launch-h">Pilotage tête haute</h2>
          <p className="launch-p">
            Quatre missions au collimateur : palier sous turbulence, virage au cap, mise en palier, couloir de portes en 3D, consignes combinées. Tu pilotes au vecteur
            vitesse, la loi à appliquer est chiffrée au briefing et le débriefing rejoue ta trajectoire en montrant où il fallait anticiper.
          </p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={onPilotage}>
              Lancer 4 missions
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2">
          <span className="mono accent launch-eopn">EOPN-011 · GÉNÉRATEUR · ÉCH. {Math.floor(etats.banque.skills[PANNES_SKILL]?.echelon ?? 1)}</span>
          <h2 className="serif launch-h">Diagnostic de panne</h2>
          <p className="launch-p">
            Le tableau vit : montée, descente, palier. Une prise Pitot ou statique se bouche, la dépression faiblit, ou rien. Le tableau se fige : quelle panne ? La correction
            rejoue le vol avec, sous chaque cadran faux, la valeur vraie et la valeur affichée.
          </p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={onPannes}>
              Lancer 8 vols
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <BanqueDomaine
          className="rise d3"
          domaines={['instruments']}
          eyebrow="EOPN-010 · EOPN-011 · COMPRENDRE LES CADRANS"
          titre="Pannes et pièges"
          texte="Pitot bouché, calage oublié, gyroscope qui dérive : des questions sur le fonctionnement des cadrans, avec l’explication au corrigé."
          onRun={onBanque}
        />
        <section className="launch panel rise d3">
          <span className="mono accent launch-eopn">MÉTHODE</span>
          <h2 className="serif launch-h">L’ordre de lecture</h2>
          <ol className="howto">
            <li>
              <b>Altimètre :</b> la petite aiguille d’abord (milliers), puis la grande (centaines). La fine à triangle donne les dizaines de milliers.
            </li>
            <li>
              <b>Horizon :</b> la maquette est fixe, c’est l’horizon qui bouge. Virage à droite, la ligne penche à gauche.
            </li>
            <li>
              <b>Variomètre :</b> au-dessus du 0, on monte ; les chiffres sont en centaines de pieds par minute.
            </li>
            <li>
              <b>Cap :</b> on lit la rose sous l’index du haut ; 21 se lit 210°.
            </li>
          </ol>
        </section>
      </div>
      <SectionHead title="Niveau par cadran" caption="Échelon de 1 à 5, réglé pour viser environ 80 % de réussite" />
      <div className="table-wrap rise d3">
        <SkillTable etat={etats.instruments} options={INST_ALL.map((s) => ({ id: s, name: INST_SKILLS[s].name }))} eopn={(id) => INST_SKILLS[id as InstSkill].eopn.join(' · ')} />
      </div>
    </div>
  );
}
