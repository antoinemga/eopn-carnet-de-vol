import { useState } from 'react';
import { ConfidencePicker, HoloPanel, HoloRange, Reticle, RingGauge, SourceTag, Verdict, type Confiance } from '../../stark/components';
import { getPrefs, setPrefs, signal, type Cue } from '../../stark/feedback';
import { useCountUp } from '../../stark/motion';
import { SRC } from '../data/sources';

const MATIERES = [
  { nom: 'Plan', role: 'Le papier quadrillé et le tracé : ce qui est posé, stable, lisible. 90 % de l’écran.', cls: 'm-plan' },
  { nom: 'Holo', role: 'La lumière projetée au-dessus du plan : ce qui répond à ton geste (panneau, réticule, cote). Jamais de fond plein.', cls: 'm-holo' },
  { nom: 'Laiton', role: 'Tout ce qui se touche : boutons, curseurs, sélection. Une seule couleur d’action.', cls: 'm-laiton' },
];

const VERBES: { nom: string; duree: string; courbe: string; usage: string; jamais: string }[] = [
  { nom: 'Tracer', duree: '1 100 ms', courbe: 'ease-in-out', usage: 'Un plan, une route, un fil qui apparaît.', jamais: 'Sur du texte à lire.' },
  { nom: 'Projeter', duree: '560 ms', courbe: 'ease', usage: 'Un panneau qui sort de l’objet touché.', jamais: 'Pour une alerte ou un menu principal.' },
  { nom: 'Verrouiller', duree: '560 ms', courbe: 'lock', usage: 'Une réponse validée, une cible trouvée.', jamais: 'Avant que la réponse soit définitive.' },
  { nom: 'Balayer', duree: '1 100 ms, une fois', courbe: 'ease-in-out', usage: 'L’arrivée d’une information nouvelle.', jamais: 'En boucle, ou pendant le chrono.' },
  { nom: 'Éclater', duree: '1 100 ms', courbe: 'ease-in-out', usage: 'Démonter un objet pour en montrer les couches.', jamais: 'Sans pouvoir le rassembler.' },
];

const CUES: { cue: Cue; label: string; quand: string }[] = [
  { cue: 'tick', label: 'Tic', quand: 'curseur, bouton rotatif' },
  { cue: 'lock', label: 'Verrou', quand: 'réponse verrouillée' },
  { cue: 'juste', label: 'Juste', quand: 'correction' },
  { cue: 'faux', label: 'Faux', quand: 'correction' },
  { cue: 'projeter', label: 'Projection', quand: 'panneau, commande' },
  { cue: 'fin', label: 'Fin', quand: 'débriefing' },
];

function Demo({ verbe }: { verbe: string }) {
  const [k, setK] = useState(0);
  return (
    <div className="demo">
      <div className="demo-stage" key={k}>
        {verbe === 'Tracer' && (
          <svg viewBox="0 0 200 90" className="demo-svg">
            <path d="M10 70 C50 10 90 80 130 30 S180 20 190 60" className="demo-line tracer" style={{ ['--len' as string]: 300 }} />
          </svg>
        )}
        {verbe === 'Projeter' && (
          <div className="holo demo-holo">
            <span className="holo-sweep" />
            <span className="cap holo-kicker">Couche 5</span>
            <b className="serif">Aiguille des 1 000 ft</b>
          </div>
        )}
        {verbe === 'Verrouiller' && <Reticle x={50} y={50} size={52} tone="accent" label="BA 705" />}
        {verbe === 'Balayer' && (
          <div className="demo-sweep">
            <span className="mono">6 300 ft</span>
            <span className="holo-sweep" />
          </div>
        )}
        {verbe === 'Éclater' && (
          <div className="demo-ecl">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} style={{ ['--i' as string]: i }} />
            ))}
          </div>
        )}
      </div>
      <button type="button" className="btn ghost small" onClick={() => setK(k + 1)}>
        Rejouer
      </button>
    </div>
  );
}

export function Systeme({ ouvrirCmd }: { ouvrirCmd: () => void }) {
  const [p, setP] = useState(getPrefs());
  const [conf, setConf] = useState<Confiance | null>('hesitant');
  const [r, setR] = useState(62);
  const [ring, setRing] = useState(0.64);
  const n = useCountUp(Math.round(ring * 15), 600);
  const maj = (x: Partial<typeof p>) => {
    setPrefs(x);
    setP(getPrefs());
  };
  return (
    <div className="page systeme">
      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">Trois matières</span>
            <span className="cap muted">tokens.css · couche --holo-*</span>
          </div>
        </div>
        <div className="matieres">
          {MATIERES.map((m) => (
            <div key={m.nom} className={`matiere ${m.cls}`}>
              <div className="m-swatch" aria-hidden="true">
                <span />
              </div>
              <h3 className="serif">{m.nom}</h3>
              <p>{m.role}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">Cinq gestes, pas un de plus</span>
            <span className="cap muted">motion.ts · coupés si « réduire les animations »</span>
          </div>
        </div>
        <div className="verbes">
          {VERBES.map((v) => (
            <article key={v.nom} className="verbe">
              <Demo verbe={v.nom} />
              <h3 className="serif">{v.nom}</h3>
              <dl>
                <dt className="cap faint">Durée</dt>
                <dd className="mono">{v.duree}</dd>
                <dt className="cap faint">Pour</dt>
                <dd>{v.usage}</dd>
                <dt className="cap faint">Jamais</dt>
                <dd>{v.jamais}</dd>
              </dl>
            </article>
          ))}
        </div>
      </section>

      <section className="sys-two">
        <div>
          <div className="section-head">
            <div className="section-left">
              <span className="serif section-title">Son et vibration</span>
              <span className="cap muted">feedback.ts · coupés par défaut</span>
            </div>
          </div>
          <div className="toggles">
            <label className="tgl">
              <input type="checkbox" checked={p.son} onChange={(e) => maj({ son: e.target.checked })} />
              <span>Son (synthétisé, aucun fichier)</span>
            </label>
            <label className="tgl">
              <input type="checkbox" checked={p.haptique} onChange={(e) => maj({ haptique: e.target.checked })} />
              <span>Vibration</span>
            </label>
          </div>
          <div className="cues">
            {CUES.map((c) => (
              <button key={c.cue} type="button" className="cue" onClick={() => signal(c.cue)} disabled={!p.son && !p.haptique}>
                <b>{c.label}</b>
                <span className="faint">{c.quand}</span>
              </button>
            ))}
          </div>
          <p className="muted small">
            Sur iPhone, Safari n’a pas d’API de vibration : le système utilise l’interrupteur natif d’iOS 18, qui produit un petit retour haptique. C’est une astuce non standard,
            une seule impulsion, qui peut disparaître avec une mise à jour. Dans cet aperçu, les vibrations ne passent pas : à tester dans l’appli installée.
          </p>
        </div>
        <div>
          <div className="section-head">
            <div className="section-left">
              <span className="serif section-title">Typographie</span>
              <span className="cap muted">4 tailles + la lecture</span>
            </div>
          </div>
          <div className="typo">
            <div className="serif t-display">Bodoni Moda italique</div>
            <div className="serif t-title">Titre de section, 28 px</div>
            <div className="t-body">Jost 16 px pour le texte courant, 70 caractères au plus par ligne.</div>
            <div className="cap">Jost capitales espacées, 11 px</div>
            <div className="mono t-readout">6 300 ft</div>
          </div>
        </div>
      </section>

      <section>
        <div className="section-head">
          <div className="section-left">
            <span className="serif section-title">Composants</span>
            <span className="cap muted">design/stark/components</span>
          </div>
          <div className="section-right">
            <button type="button" className="btn ghost small" onClick={ouvrirCmd}>
              Ouvrir la commande
            </button>
          </div>
        </div>
        <div className="comps">
          <div className="comp">
            <span className="cap faint">RingGauge</span>
            <div className="comp-row">
              <RingGauge value={ring} size={120} label="Mission du jour">
                <span className="mono ring-big">
                  {n}
                  <small> / 15 min</small>
                </span>
              </RingGauge>
              <RingGauge value={0.9} size={72} tone="ok" />
              <RingGauge value={0.3} size={72} tone="holo" />
            </div>
            <button type="button" className="btn ghost small" onClick={() => setRing(Math.round(Math.random() * 100) / 100)}>
              Nouvelle valeur
            </button>
          </div>
          <div className="comp">
            <span className="cap faint">HoloRange</span>
            <HoloRange id="sys-range" label="Estimation" min={0} max={100} step={1} value={r} onChange={setR} marks={[0, 25, 50, 75, 100]} format={(x) => `${x} %`} />
            <span className="cap faint">ConfidencePicker</span>
            <ConfidencePicker value={conf} onChange={setConf} />
          </div>
          <div className="comp">
            <span className="cap faint">SourceTag · 5 statuts</span>
            <div className="srcs">
              <SourceTag statut="officiel" sources={[SRC.phak]} date="2026-12-11" />
              <SourceTag statut="constructeur" sources={[SRC.dassault]} date="2026-12-11" />
              <SourceTag statut="secondaire" sources={[SRC.synthese2025]} date="2025-01-01" />
              <SourceTag statut="calcule" methode="distance entre deux pistes, Lambert-93" />
              <SourceTag statut="incertain" sources={[{ titre: 'Forum spécialisé' }]} date="2026-12-11" />
            </div>
          </div>
          <div className="comp wide">
            <span className="cap faint">Verdict · juste / proche / faux</span>
            <div className="verdicts">
              <Verdict issue="juste" attendu="10,9 m" ecart="Écart : 0,2 m" pourquoi="Dans la tolérance de ± 0,5 m." />
              <Verdict issue="proche" attendu="58 km" ecart="tolérance : 40 km" pourquoi="Entre une et deux fois la tolérance : « proche » est calculé, jamais stocké." />
              <Verdict issue="faux" attendu="6 300 ft" ecart="Ta réponse : 3 600 ft" pourquoi="Inversion des aiguilles : la courte donne les milliers." />
            </div>
          </div>
          <div className="comp wide">
            <span className="cap faint">HoloPanel</span>
            <HoloPanel kicker="Couche 2" title="Capsules anéroïdes">
              <p>Fond quasi transparent, filet holo, repères de coin, une ligne de balayage qui passe une fois. Le texte garde un contraste lisible sur le plan.</p>
            </HoloPanel>
          </div>
        </div>
      </section>
    </div>
  );
}
