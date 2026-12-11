import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfidencePicker, HoloPanel, RingGauge, SourceTag, Verdict, type Confiance, type Issue } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { Hud, avancer, facteurCharge, incidence, mach, tauxVirage, vario, type Symbole, type Vol } from '../components/Hud';
import { Stick } from '../components/Stick';
import type { Vue } from '../App';
import { Bilan } from './Entrainement';

type Mode = 'piloter' | 'decouvrir' | 'entrainer';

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

export function Ouverture({ aller }: { aller: (v: Vue) => void }) {
  const [mode, setMode] = useState<Mode>('piloter');
  const vol = useRef<Vol>({ pitch: 4, bank: 0, hdg: 47, spd: 360, alt: 12000, thr: 0.62 });
  const cible = useRef({ pitch: 4, bank: 0 });
  const dernier = useRef(0); // horodatage de la dernière commande humaine
  const gele = useRef<Vol | null>(null);
  const [lu, setLu] = useState<Vol>(vol.current);
  const [sel, setSel] = useState<Symbole | null>(null);
  const [masque, setMasque] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  // Boucle de simulation : hors de React ; l'interface lit l'état 8 fois par seconde.
  useEffect(() => {
    let raf = 0;
    let t0 = performance.now();
    let acc = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      if (performance.now() - dernier.current > 4000) {
        // Pilote automatique de démonstration : virages en S doux, palier.
        const s = t / 1000;
        cible.current = { bank: 28 * Math.sin(s / 5), pitch: incidence(vol.current.spd) + 1.5 * Math.sin(s / 7) + (12000 - vol.current.alt) / 2500 };
      }
      vol.current = avancer(vol.current, cible.current, dt);
      acc += dt;
      if (acc > 0.12) {
        acc = 0;
        setLu({ ...vol.current });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const commander = (nx: number, ny: number) => {
    // nx, ny entre -1 et 1 ; ny positif = piqué. Neutre = palier.
    dernier.current = performance.now();
    cible.current = { bank: Math.max(-1, Math.min(1, nx)) * 60, pitch: incidence(vol.current.spd) - Math.max(-1, Math.min(1, ny)) * 14 };
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (mode !== 'piloter' || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      if ((e.target as HTMLElement).closest('input, textarea, [role="slider"]')) return;
      e.preventDefault();
      dernier.current = performance.now();
      const c = cible.current;
      if (e.key === 'ArrowLeft') c.bank = Math.max(-60, c.bank - 10);
      if (e.key === 'ArrowRight') c.bank = Math.min(60, c.bank + 10);
      if (e.key === 'ArrowUp') c.pitch = Math.max(-15, c.pitch - 2);
      if (e.key === 'ArrowDown') c.pitch = Math.min(25, c.pitch + 2);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mode]);

  const get = useMemo(() => () => gele.current ?? vol.current, []);

  return (
    <div className="ouv">
      <section className={`cockpit mode-${mode}`}>
        <div
          ref={stage}
          className="cockpit-stage"
          onPointerMove={(e) => {
            if (mode !== 'piloter' || e.pointerType !== 'mouse') return;
            const r = stage.current!.getBoundingClientRect();
            // Souris : on pointe le nez (souris en haut = cabré).
            commander(((e.clientX - r.left) / r.width - 0.5) * 2.4, ((e.clientY - r.top) / r.height - 0.48) * 2.4);
          }}
        >
          <div className="combiner" aria-hidden="true" />
          <Hud get={get} sel={mode === 'decouvrir' ? sel : null} masque={masque} />
          <span className="cap accent cockpit-kicker">Collimateur tête haute · symbologie générique</span>
          {mode === 'piloter' && <p className="cockpit-hint mono">Souris : pointe le nez · flèches comme un manche (↑ = piqué) · lâche 4 s : pilote automatique</p>}
        </div>

        <div className="cockpit-side">
          <div className="cockpit-head">
            <h1 className="serif ouv-h">Prends les commandes.</h1>
            <div className="seg mini" role="tablist" aria-label="Mode">
              {(
                [
                  ['piloter', 'Piloter'],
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
                  onClick={() => {
                    setMode(m);
                    setSel(null);
                    setMasque(false);
                    gele.current = null;
                    signal('projeter');
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          {mode === 'piloter' && <Piloter v={lu} commander={commander} setThr={(t) => (vol.current = { ...vol.current, thr: t })} />}
          {mode === 'decouvrir' && <Decouvrir sel={sel} setSel={setSel} />}
          {mode === 'entrainer' && <Flash gele={gele} setMasque={setMasque} />}
        </div>
      </section>

      <section className="ouv-band">
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce que Stark ajoute</h2>
          <ul className="ticks">
            <li>
              <b>Des instruments vivants</b> : HUD pilotable, altimètre qu’on démonte, table de mission en 3D. On apprend en agissant sur l’avion.
            </li>
            <li>
              <b>Une couche holo</b> au-dessus du plan : panneaux qui se déplient depuis l’objet touché, réticules qui verrouillent, routes qui se tracent.
            </li>
            <li>
              <b>Un débriefing qui pense</b> : confiance déclarée avant la correction ; une erreur « sûr » passe en tête des révisions.
            </li>
          </ul>
          <div className="row-actions">
            <button type="button" className="btn" onClick={() => aller('mission')}>
              Table de mission
            </button>
            <button type="button" className="btn ghost" onClick={() => aller('decouverte')}>
              Leçon altimètre
            </button>
          </div>
        </div>
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce qui ne bouge pas</h2>
          <ul className="ticks quiet">
            <li>La DA V4 : bleu de plan, calque ivoire, laiton pour ce qui se touche.</li>
            <li>Une action principale par écran, une navigation identique partout.</li>
            <li>Chaque chiffre porte son statut, sa source et sa date.</li>
          </ul>
        </div>
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce qui est interdit</h2>
          <ul className="ticks bad">
            <li>Néon, lueur permanente, pulsation décorative.</li>
            <li>Un effet de plus de 90 ms pendant l’effort chronométré.</li>
            <li>Un son ou une vibration activés par défaut.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

/* ---------- Piloter : les lois du vol, en direct ---------- */
function Piloter({ v, commander, setThr }: { v: Vol; commander: (x: number, y: number) => void; setThr: (t: number) => void }) {
  const [thr, setT] = useState(v.thr);
  const tv = tauxVirage(v.bank, v.spd);
  return (
    <HoloPanel kicker="Les lois du vol, en direct" title="Incline, et regarde le cap tourner." from="right">
      <div className="lois">
        <div className="loi">
          <span className="cap faint">Taux de virage</span>
          <span className="mono loi-v">{Math.abs(tv).toFixed(1)} °/s</span>
          <span className="loi-f mono">1 091 × tan {Math.abs(Math.round(v.bank))}° ÷ {Math.round(v.spd)} kt</span>
        </div>
        <div className="loi">
          <span className="cap faint">Facteur de charge</span>
          <span className="mono loi-v">{facteurCharge(v.bank).toFixed(2)} G</span>
          <span className="loi-f mono">1 ÷ cos {Math.abs(Math.round(v.bank))}° (virage en palier)</span>
        </div>
        <div className="loi">
          <span className="cap faint">Vitesse verticale</span>
          <span className="mono loi-v">
            {vario(v) >= 0 ? '+' : '−'}
            {Math.abs(Math.round(vario(v) / 10) * 10).toLocaleString('fr-FR')} ft/min
          </span>
          <span className="loi-f mono">101,3 × V × sin(pente)</span>
        </div>
        <div className="loi">
          <span className="cap faint">Mach</span>
          <span className="mono loi-v">{mach(v.spd, v.alt).toFixed(2)}</span>
          <span className="loi-f mono">vitesse du son plus faible en altitude</span>
        </div>
      </div>
      <div className="pilot-ctrl">
        <Stick onMove={commander} />
        <label className="thr">
          <span className="cap faint">Manette</span>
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
          <span className="mono">{Math.round(thr * 100)} %</span>
        </label>
      </div>
      <SourceTag statut="calcule" methode="formules standard de mécanique du vol ; modèle simplifié, pas un simulateur certifié" />
    </HoloPanel>
  );
}

/* ---------- Découvrir : chaque symbole expliqué ---------- */
function Decouvrir({ sel, setSel }: { sel: Symbole | null; setSel: (s: Symbole) => void }) {
  const s = SYMBOLES.find((x) => x.id === sel);
  return (
    <div className="hud-learn">
      <span className="cap accent">Touche un symbole : il s’allume sur le HUD</span>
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
  );
}

/* ---------- S'entraîner : lecture flash, 3 secondes ---------- */
type Q = { type: 'cap' | 'altitude' | 'vitesse' | 'inclinaison'; vol: Vol; choix: string[]; bon: string; pourquoi: string };
const R5 = (n: number) => Math.round(n / 5) * 5;
const fmtCap = (h: number) => String(((Math.round(h) % 360) + 360) % 360).padStart(3, '0');
function melange<T>(a: T[]): T[] {
  return a
    .map((x) => [Math.random(), x] as const)
    .sort((p, q) => p[0] - q[0])
    .map((p) => p[1]);
}
/** Deux décalages distincts tirés au hasard : la bonne réponse n'a pas de position prévisible. */
function deux(offs: number[]): [number, number] {
  const m = melange(offs);
  return [m[0], m[1]];
}
function question(k: number): Q {
  const vol: Vol = {
    hdg: R5(Math.random() * 360),
    alt: Math.round((1500 + Math.random() * 28000) / 100) * 100,
    spd: Math.round((220 + Math.random() * 300) / 10) * 10,
    bank: R5((Math.random() * 2 - 1) * 50) || 15,
    pitch: 2 + Math.random() * 8,
    thr: 0.6,
  };
  const type = (['cap', 'inclinaison', 'altitude', 'vitesse', 'cap'] as const)[k % 5];
  if (type === 'cap') {
    const b = fmtCap(vol.hdg);
    const [o1, o2] = deux([-30, -20, -10, 10, 20, 30]);
    return { type, vol, bon: b, choix: melange([b, fmtCap(vol.hdg + 180), fmtCap(vol.hdg + o1), fmtCap(vol.hdg + o2)]), pourquoi: 'Lis la valeur encadrée sous le triangle, pas les graduations voisines. Le cap opposé (± 180°) est l’erreur grave.' };
  }
  if (type === 'inclinaison') {
    const a = Math.abs(vol.bank);
    const cote = vol.bank > 0 ? 'droite' : 'gauche';
    const autre = vol.bank > 0 ? 'gauche' : 'droite';
    const b = `${a}° à ${cote}`;
    const alt2 = a >= 30 ? a - 15 : a + 15;
    return { type, vol, bon: b, choix: melange([b, `${a}° à ${autre}`, `${alt2}° à ${cote}`, `${a + 30 > 60 ? a - 10 : a + 30}° à ${cote}`]), pourquoi: 'L’horizon penche à l’opposé de l’avion : horizon descendant vers la gauche = avion incliné à droite. Le triangle d’inclinaison tranche.' };
  }
  if (type === 'altitude') {
    const f = (n: number) => `${n.toLocaleString('fr-FR')} ft`;
    const o = melange([-1000, -500, -300, 300, 500, 1000]).slice(0, 3);
    return { type, vol, bon: f(vol.alt), choix: melange([f(vol.alt), ...o.map((d) => f(vol.alt + d))]), pourquoi: 'La boîte de droite donne l’altitude exacte ; la bande sert à voir la tendance.' };
  }
  const f = (n: number) => `${n} kt`;
  const o = melange([-50, -30, -20, -10, 10, 20, 30, 50]).slice(0, 3);
  return { type, vol, bon: f(vol.spd), choix: melange([f(vol.spd), ...o.map((d) => f(vol.spd + d))]), pourquoi: 'La boîte de gauche donne la vitesse en nœuds. Lis-la en premier, elle bouge vite.' };
}
const LIBELLE: Record<Q['type'], string> = { cap: 'Quel était le cap ?', altitude: 'Quelle était l’altitude ?', vitesse: 'Quelle était la vitesse ?', inclinaison: 'Quelle était l’inclinaison ?' };
const N_FLASH = 5;
const REGARD = 3000;

function Flash({ gele, setMasque }: { gele: React.RefObject<Vol | null>; setMasque: (m: boolean) => void }) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'pret' | 'regard' | 'question' | 'verdict'>('pret');
  const [q, setQ] = useState<Q>(() => question(0));
  const [rep, setRep] = useState<string | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ issue: Issue; conf: Confiance }[]>([]);
  const [reste, setReste] = useState(REGARD);

  useEffect(() => () => {
    gele.current = null;
    setMasque(false);
  }, [gele, setMasque]);

  const lancer = (k: number) => {
    const nq = question(k);
    setQ(nq);
    setRep(null);
    setConf(null);
    gele.current = nq.vol;
    setMasque(false);
    setPhase('regard');
    signal('projeter');
    const t0 = performance.now();
    const id = setInterval(() => {
      const r = REGARD - (performance.now() - t0);
      setReste(Math.max(0, r));
      if (r <= 0) {
        clearInterval(id);
        setMasque(true);
        setPhase('question');
      }
    }, 50);
  };

  if (res.length === N_FLASH && phase === 'pret')
    return (
      <Bilan
        res={res}
        titre="Lecture flash : 5 regards de 3 s"
        rejouer={() => {
          setRes([]);
          setI(0);
          gele.current = null;
          setMasque(false);
        }}
      />
    );

  return (
    <div className="hud-learn">
      <span className="cap accent">
        Lecture flash · {Math.min(i + 1, N_FLASH)} / {N_FLASH}
      </span>
      {phase === 'pret' && (
        <>
          <h2 className="serif q-title">Trois secondes pour tout lire.</h2>
          <p className="muted">Le HUD se fige, puis s’éteint. Une seule question tombe : cap, inclinaison, altitude ou vitesse. Tu ne sais pas laquelle.</p>
          <div className="row-actions">
            <button type="button" className="btn" onClick={() => lancer(i)}>
              {i === 0 ? 'Commencer' : 'Regard suivant'}
            </button>
          </div>
        </>
      )}
      {phase === 'regard' && (
        <div className="flash-count">
          <RingGauge value={reste / REGARD} size={110} tone="holo" ticks={30}>
            <span className="mono flash-n">{(reste / 1000).toFixed(1)}</span>
          </RingGauge>
          <p className="muted">Regarde le HUD.</p>
        </div>
      )}
      {(phase === 'question' || phase === 'verdict') && (
        <>
          <h2 className="serif q-title">{LIBELLE[q.type]}</h2>
          <div className="choices">
            {q.choix.map((c) => (
              <button
                key={c}
                type="button"
                className={`choice mono${rep === c ? ' picked' : ''}${phase === 'verdict' && c === q.bon ? ' ok' : ''}${phase === 'verdict' && rep === c && c !== q.bon ? ' bad' : ''}`}
                disabled={phase === 'verdict'}
                onClick={() => (setRep(c), signal('tick'))}
              >
                {c}
              </button>
            ))}
          </div>
          {rep && phase === 'question' && (
            <ConfidencePicker
              value={conf}
              onChange={(c) => {
                setConf(c);
                const ok = rep === q.bon;
                setRes((r) => [...r, { issue: ok ? 'juste' : 'faux', conf: c }]);
                setPhase('verdict');
                setMasque(false);
                signal(ok ? 'juste' : 'faux');
              }}
            />
          )}
          {phase === 'verdict' && (
            <Verdict
              issue={rep === q.bon ? 'juste' : 'faux'}
              attendu={q.bon}
              ecart={rep !== q.bon ? `Ta réponse : ${rep}` : undefined}
              pourquoi={q.pourquoi}
              playKey={i}
              actions={
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    gele.current = null;
                    setI(i + 1);
                    setPhase('pret');
                  }}
                >
                  {i + 1 < N_FLASH ? 'Regard suivant' : 'Débriefing'}
                </button>
              }
            />
          )}
        </>
      )}
      <SourceTag statut="calcule" methode="situations tirées au hasard ; format inspiré des tests de lecture rapide, non officiel" />
    </div>
  );
}

