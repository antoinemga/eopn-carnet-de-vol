// Collimateur tête haute pilotable (Cockpit, mode Découvrir) : repris du terrain d'essai du fil Design (Ouverture.tsx).
// Piloter : les lois du vol en direct. Comprendre : chaque symbole s'allume sur le HUD avec son explication.

import { useEffect, useMemo, useRef, useState } from 'react';
import { HoloPanel, SourceTag } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { PILOTAGE_SKILL, manetteEquilibre, pas, type Avion } from '../gen/pilotage';
import { Hud, facteurCharge, mach, tauxVirage, vario, type Geo, type Symbole, type Vol } from '../instruments/Hud';
import { dessinerManche, lireInverse, useManche } from '../instruments/manche';
import { Stick } from '../instruments/Stick';
import { go } from '../lib/router';
import { versVol } from './Pilotage';
import './hud.css';

type Mode = 'piloter' | 'comprendre';

const SYMBOLES: { id: Symbole; nom: string; texte: string }[] = [
  { id: 'avion', nom: 'Repère avion', texte: 'Le « W » fixe au centre : l’axe du fuselage. Sa position sur l’échelle donne l’assiette, c’est-à-dire où pointe le nez.' },
  { id: 'fpm', nom: 'Vecteur vitesse', texte: 'Le petit avion rond : là où l’avion va vraiment. Il est sous le repère avion d’un angle égal à l’incidence. Posé sur l’horizon, l’avion vole en palier.' },
  { id: 'horizon', nom: 'Ligne d’horizon', texte: 'Le 0° de l’échelle de tangage. Elle s’incline à l’opposé de l’avion : quand tu inclines à droite, elle penche à gauche.' },
  { id: 'echelle', nom: 'Échelle de tangage', texte: 'Un barreau tous les 5°. Pleins au-dessus de l’horizon (cabré), pointillés en dessous (piqué). Les crochets aux bouts pointent vers l’horizon.' },
  { id: 'cap', nom: 'Bande de cap', texte: 'Le cap en degrés, de 000 à 359. 090 = est, 180 = sud, 270 = ouest. La valeur encadrée est le cap actuel.' },
  { id: 'vitesse', nom: 'Bande de vitesse', texte: 'À gauche, en nœuds (kt). 1 kt = 1,852 km/h. Elle défile vers le bas quand la vitesse augmente.' },
  { id: 'altitude', nom: 'Bande d’altitude', texte: 'À droite, en pieds (ft). Dessous : la vitesse verticale en ft/min, positive en montée.' },
  { id: 'inclinaison', nom: 'Échelle d’inclinaison', texte: 'Graduée à 10, 20, 30, 45 et 60°. Le triangle indique l’inclinaison de l’avion.' },
  { id: 'donnees', nom: 'Mach, G et incidence', texte: 'Mach : vitesse rapportée à celle du son, qui baisse avec l’altitude. G : facteur de charge, 2 G à 60° d’inclinaison en palier. α : incidence, en degrés.' },
];

export function HudVue() {
  const [mode, setMode] = useState<Mode>('piloter');
  const { setMode: setMode0 } = useCarnet();
  const stage = useRef<HTMLDivElement>(null);
  const init = (): Avion => ({ t: 0, n: 0, e: 0, alt: 12000, hdg: 47, spd: 360, bank: 0, gamma: 0, thr: manetteEquilibre(360) });
  const etat = useRef<Avion>(init());
  const vol = useRef<Vol>(versVol(etat.current));
  const [inverse] = useState(lireInverse);
  const manche = useManche(stage, { actif: mode === 'piloter', thr0: etat.current.thr, inverse });
  const [lu, setLu] = useState<Vol>(vol.current);
  const [sel, setSel] = useState<Symbole | null>(null);

  // Simulation hors de React (mêmes lois et mêmes commandes que l'exercice) ; l'interface lit l'état 8 fois par seconde.
  useEffect(() => {
    let raf = 0;
    let t0 = performance.now();
    let acc = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      const cmd = manche.lire(dt);
      let s = pas(etat.current, cmd, dt);
      if (s.alt < 500) s = { ...s, alt: 500, gamma: Math.max(0, s.gamma) }; // plancher : on ne s'écrase pas en découverte
      etat.current = s;
      vol.current = versVol(s);
      acc += dt;
      if (acc > 0.12) {
        acc = 0;
        setLu({ ...vol.current });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [manche]);

  const commander = (nx: number, ny: number) => manche.externe(nx, ny);
  const overlay = useMemo(
    () => (ctx: CanvasRenderingContext2D, g: Geo) => {
      if (mode !== 'piloter') return;
      const r = g.mob ? 20 : 26;
      dessinerManche(ctx, manche.brut, g.W - 44 - r, g.H - 44 - r, r, g.HOLO, g.FAINT, g.ACC); // en bas à droite : la légende occupe le bas
    },
    [mode, manche],
  );

  const get = useMemo(() => () => vol.current, []);
  const s = SYMBOLES.find((x) => x.id === sel);

  return (
    <section className={`hudv mode-${mode}`}>
      <div ref={stage} className="hudv-stage">
        <div className="combiner" aria-hidden="true" />
        <Hud get={get} sel={mode === 'comprendre' ? sel : null} overlay={overlay} />
        <span className="mono accent hudv-kicker">COLLIMATEUR TÊTE HAUTE · SYMBOLOGIE GÉNÉRIQUE</span>
        {mode === 'piloter' && <p className="hudv-hint mono">Glisse sur le collimateur ou flèches / ZQSD (↑ = piqué) · gaz R et F · au neutre, l’avion garde inclinaison et pente</p>}
      </div>

      <div className="hudv-side">
        <div className="hudv-head">
          <h2 className="serif hudv-h">{mode === 'piloter' ? 'Prends les commandes.' : 'Lis le collimateur.'}</h2>
          <div className="hudv-seg" role="tablist" aria-label="Mode du collimateur">
            {(
              [
                ['piloter', 'Piloter'],
                ['comprendre', 'Les symboles'],
              ] as const
            ).map(([m, l]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={mode === m ? 'on' : ''}
                onClick={() => {
                  setMode(m);
                  setSel(null);
                  signal('projeter');
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {mode === 'piloter' ? (
          <>
            <Lois v={lu} commander={commander} setThr={(t) => manche.setThr(t)} />
            <div className="launch-row">
              <button type="button" className="btn ghost" onClick={() => ((etat.current = { ...etat.current, bank: 0, gamma: 0 }), signal('lock'))}>
                Remettre ailes à plat et palier
              </button>
              <button type="button" className="btn" onClick={() => (setMode0('entrainer'), go('cockpit', { train: PILOTAGE_SKILL }))}>
                S’entraîner : 4 missions
              </button>
            </div>
          </>
        ) : (
          <div className="hud-learn">
            <span className="mono accent loi-f">TOUCHE UN SYMBOLE : IL S’ALLUME SUR LE HUD</span>
            <div className="sym-grid">
              {SYMBOLES.map((x) => (
                <button key={x.id} type="button" className={`layer-b${sel === x.id ? ' on' : ''}`} onClick={() => (setSel(x.id), signal('lock'))}>
                  {x.nom}
                </button>
              ))}
            </div>
            {s && (
              <HoloPanel kicker="Symbole" title={s.nom} from="right" playKey={s.id}>
                <p>{s.texte}</p>
              </HoloPanel>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Lois({ v, commander, setThr }: { v: Vol; commander: (x: number, y: number) => void; setThr: (t: number) => void }) {
  const [thr, setT] = useState(v.thr);
  const tv = tauxVirage(v.bank, v.spd);
  const vz = vario(v);
  return (
    <HoloPanel kicker="Les lois du vol, en direct" title="Incline, et regarde le cap tourner." from="right">
      <div className="lois">
        <div className="loi">
          <span className="mono muted cap">TAUX DE VIRAGE</span>
          <span className="mono loi-v">{Math.abs(tv).toFixed(1).replace('.', ',')} °/s</span>
          <span className="loi-f mono">1 091 × tan {Math.abs(Math.round(v.bank))}° ÷ {Math.round(v.spd)} kt</span>
        </div>
        <div className="loi">
          <span className="mono muted cap">FACTEUR DE CHARGE</span>
          <span className="mono loi-v">{facteurCharge(v.bank).toFixed(2).replace('.', ',')} G</span>
          <span className="loi-f mono">1 ÷ cos {Math.abs(Math.round(v.bank))}° (virage en palier)</span>
        </div>
        <div className="loi">
          <span className="mono muted cap">VITESSE VERTICALE</span>
          <span className="mono loi-v">
            {vz >= 0 ? '+' : '−'}
            {Math.abs(Math.round(vz / 10) * 10).toLocaleString('fr-FR')} ft/min
          </span>
          <span className="loi-f mono">101,3 × V × sin(pente)</span>
        </div>
        <div className="loi">
          <span className="mono muted cap">MACH</span>
          <span className="mono loi-v">{mach(v.spd, v.alt).toFixed(2).replace('.', ',')}</span>
          <span className="loi-f mono">vitesse du son plus faible en altitude</span>
        </div>
      </div>
      <div className="pilot-ctrl">
        <Stick onMove={commander} />
        <label className="thr mono muted">
          <span>MANETTE</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(thr * 100)}
            onChange={(e) => {
              const t = Number(e.target.value) / 100;
              setT(t);
              setThr(t);
            }}
            aria-label="Manette des gaz"
          />
          <span>{Math.round(thr * 100)} %</span>
        </label>
      </div>
      <SourceTag statut="calcule" methode="formules standard de mécanique du vol ; modèle simplifié, pas un simulateur certifié" />
    </HoloPanel>
  );
}
