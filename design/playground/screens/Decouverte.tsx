import { useMemo, useState } from 'react';
import { ConfidencePicker, HoloPanel, Reticle, SourceTag, Stepper, Verdict, type Confiance } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { useParallax } from '../../stark/motion';
import { Altimeter, COUCHES } from '../components/Altimeter';
import { Knob } from '../components/Knob';
import { CHECKS, PREDIS, fmt, ordre, type AltiItem } from '../lib/alti-items';
import { altIndiquee, ftParHpa, pressionA } from '../lib/isa';
import { SRC } from '../data/sources';

const ETAPES = ['Prédire', 'Démonter', 'Manipuler', 'Vérifier', 'Retenir'];

export function Decouverte({ allerEntrainement }: { allerEntrainement: () => void }) {
  const [k, setK] = useState(0);
  const [done, setDone] = useState(0);
  const [resultats, setResultats] = useState<{ juste: boolean; conf: Confiance }[]>([]);
  const next = () => {
    signal('projeter');
    setK((x) => x + 1);
    setDone((d) => Math.max(d, k + 1));
  };
  return (
    <div className="page lecon">
      <div className="lecon-meta">
        <span className="cap faint">Leçon · Instruments · niveau 1 · 6 min</span>
        <span className="lecon-obj">
          À la fin, tu lis un altimètre sans te tromper d’aiguille et tu sais ce que change le calage.
        </span>
      </div>
      <Stepper steps={ETAPES} current={k} done={done} onPick={(i) => setK(i)} />
      <div className="lecon-stage">
        {k === 0 && <Predire onNext={next} />}
        {k === 1 && <Demonter onNext={next} />}
        {k === 2 && <Manipuler onNext={next} />}
        {k === 3 && (
          <Verifier
            onDone={(r) => {
              setResultats(r);
              next();
            }}
          />
        )}
        {k === 4 && <Retenir resultats={resultats} allerEntrainement={allerEntrainement} rejouer={() => (setK(0), setResultats([]))} />}
      </div>
    </div>
  );
}

/* ---------- 1. PRÉDIRE (étape « predis ») ---------- */
function Predire({ onNext }: { onNext: () => void }) {
  const [rep, setRep] = useState<number | null>(null);
  const choix = useMemo(() => ordre(PREDIS.choix, 7), []);
  const pick = choix.find((c) => c.v === rep);
  return (
    <div className="split">
      <div className="split-fig">
        <Altimeter alt={PREDIS.alt} size="min(100%, 380px)" />
      </div>
      <div className="split-side">
        <span className="cap accent">Avant toute explication</span>
        <h2 className="serif q-title">Que lit cet altimètre ?</h2>
        <p className="muted">Réponds à l’instinct. Ce n’est pas noté : se tromper ici aide à retenir la correction.</p>
        <div className="choices">
          {choix.map((c) => (
            <button
              key={c.v}
              type="button"
              className={`choice mono${rep === c.v ? (c.v === PREDIS.alt ? ' ok' : ' bad') : ''}${rep !== null && c.v === PREDIS.alt ? ' ok' : ''}`}
              disabled={rep !== null}
              onClick={() => {
                setRep(c.v);
                signal(c.v === PREDIS.alt ? 'juste' : 'faux');
              }}
            >
              {fmt(c.v)}
            </button>
          ))}
        </div>
        {pick && (
          <HoloPanel kicker="Révélation" title={`Il lit ${fmt(PREDIS.alt)}.`} from="top" playKey={rep ?? 0}>
            {pick.v !== PREDIS.alt && <p className="bad-text">{pick.pourquoi}</p>}
            <p>
              Trois aiguilles, trois échelles. On les lit de la plus lente à la plus rapide : les dizaines de milliers, puis les milliers, puis les centaines. Démontons-le pour voir pourquoi.
            </p>
            <SourceTag statut="officiel" sources={[SRC.phak]} date={SRC.phak.consulte} />
            <div className="row-actions">
              <button type="button" className="btn" onClick={onNext}>
                Démonter l’instrument
              </button>
            </div>
          </HoloPanel>
        )}
      </div>
    </div>
  );
}

/* ---------- 2. DÉMONTER (étape « widget » : alti-eclate) ---------- */
function Demonter({ onNext }: { onNext: () => void }) {
  const [eclate, setEclate] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [vues, setVues] = useState<Set<number>>(new Set());
  const par = useParallax<HTMLDivElement>();
  const choisir = (i: number) => {
    if (!eclate) setEclate(true);
    setSel(i);
    setVues((v) => new Set(v).add(i));
    signal('lock');
  };
  const c = sel !== null ? COUCHES[sel] : null;
  return (
    <div className="split">
      <div className="split-fig eclate-fig" ref={par}>
        <Altimeter alt={6300} exploded={eclate} selected={sel} onSelect={choisir} size="min(100%, 400px)" />
        <button
          type="button"
          className="btn ghost small eclate-toggle"
          onClick={() => {
            setEclate((e) => !e);
            signal(eclate ? 'tick' : 'projeter');
            if (eclate) setSel(null);
          }}
        >
          {eclate ? 'Rassembler' : 'Éclater l’instrument'}
        </button>
      </div>
      <div className="split-side">
        <span className="cap accent">Six couches · {vues.size} / 6 vues</span>
        <h2 className="serif q-title">Touche une couche.</h2>
        <ol className="layers">
          {COUCHES.map((l, i) => (
            <li key={l.id}>
              <button type="button" className={`layer-b${sel === i ? ' on' : ''}${vues.has(i) ? ' seen' : ''}`} onClick={() => choisir(i)}>
                <span className="mono layer-n">{i + 1}</span>
                <span>{l.nom}</span>
              </button>
            </li>
          ))}
        </ol>
        {c && (
          <HoloPanel kicker={`Couche ${sel! + 1}`} title={c.nom} from="left" playKey={sel!}>
            <p>{c.role}</p>
            {c.piege && (
              <p className="piege">
                <span className="cap">Piège</span> {c.piege}
              </p>
            )}
          </HoloPanel>
        )}
        <div className="row-actions">
          <SourceTag statut="officiel" sources={[SRC.phak]} />
          <button type="button" className="btn" onClick={onNext} disabled={vues.size < 3}>
            {vues.size < 3 ? `Encore ${3 - vues.size} couche${3 - vues.size > 1 ? 's' : ''}` : 'Manipuler le calage'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 3. MANIPULER (étape « widget » : alti-calage) ---------- */
const TERRAIN = 600; // ft, altitude du terrain de l'exemple
const QNH = 1021; // hPa, pression du jour de l'exemple
const P_SOL = pressionA(TERRAIN, QNH);
const QFE = Math.round(P_SOL);

function Manipuler({ onNext }: { onNext: () => void }) {
  const [calage, setCalage] = useState(1013);
  const [reussi, setReussi] = useState(false);
  const ind = altIndiquee(P_SOL, calage);
  const pente = ftParHpa(TERRAIN, QNH);
  const onCal = (v: number) => {
    setCalage(v);
    if (!reussi && v === QNH) {
      setReussi(true);
      signal('lock');
    }
  };
  const mode = calage === QNH ? 'QNH' : calage === QFE ? 'QFE' : calage === 1013 ? 'STD' : null;
  return (
    <div className="split">
      <div className="split-fig calage-fig">
        <div className="calage-inst">
          <Altimeter alt={Math.max(0, ind)} calage={calage} size="min(100%, 340px)" />
          {reussi && calage === QNH && <Reticle x={50} y={50} size={120} tone="ok" playKey="ok" />}
        </div>
        <div className="calage-ctrl">
          <Knob value={calage} min={980} max={1050} onChange={onCal} label="Bouton de calage, en hectopascals" />
          <div className="readouts">
            <div>
              <span className="cap faint">Calage</span>
              <span className="mono readout">{calage} hPa</span>
            </div>
            <div>
              <span className="cap faint">Altitude indiquée</span>
              <span className="mono readout big">{Math.round(ind).toLocaleString('fr-FR')} ft</span>
            </div>
          </div>
        </div>
      </div>
      <div className="split-side">
        <span className="cap accent">Mission</span>
        <h2 className="serif q-title">Au parking, cale l’altimètre pour qu’il indique l’altitude du terrain.</h2>
        <p className="muted">
          Terrain à <b className="mono">{TERRAIN} ft</b>. Tourne le bouton (ou utilise ±, la molette ou les flèches). Observe dans quel sens l’altitude bouge.
        </p>
        {!reussi && (
          <p className="hint mono">
            Écart : {Math.round(ind - TERRAIN) > 0 ? '+' : ''}
            {Math.round(ind - TERRAIN).toLocaleString('fr-FR')} ft
          </p>
        )}
        {reussi && (
          <HoloPanel kicker="Verrouillé" title={`Calé au QNH : ${QNH} hPa.`} tone="ok" playKey="qnh">
            <p>
              Le QNH est la pression qui fait lire au sol l’altitude du terrain. Monter le calage d’1 hPa fait monter l’indication d’environ{' '}
              <b className="mono">{Math.round(pente)} ft</b> ici. Essaie les deux autres calages :
            </p>
            <div className="presets">
              {(
                [
                  ['QNH', QNH, 'Altitude : au-dessus du niveau moyen de la mer. Approche, tour de piste.'],
                  ['QFE', QFE, 'Hauteur : 0 au sol du terrain de référence.'],
                  ['STD', 1013, 'Calage standard 1013 hPa : niveaux de vol (FL), en croisière.'],
                ] as const
              ).map(([n, v, d]) => (
                <button key={n} type="button" className={`preset${mode === n ? ' on' : ''}`} onClick={() => (onCal(v), signal('lock'))}>
                  <span className="mono preset-n">
                    {n} · {v}
                  </span>
                  <span>{d}</span>
                </button>
              ))}
            </div>
            <SourceTag statut="calcule" methode="Atmosphère type OACI, exemple fictif : terrain 600 ft, QNH 1021 hPa" />
            <div className="row-actions">
              <button type="button" className="btn" onClick={onNext}>
                Vérifier ce que tu as appris
              </button>
            </div>
          </HoloPanel>
        )}
      </div>
    </div>
  );
}

/* ---------- 4. VÉRIFIER (étapes « check ») ---------- */
function Verifier({ onDone }: { onDone: (r: { juste: boolean; conf: Confiance }[]) => void }) {
  const [i, setI] = useState(0);
  const [rep, setRep] = useState<number | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [res, setRes] = useState<{ juste: boolean; conf: Confiance }[]>([]);
  const item: AltiItem = CHECKS[i];
  const choix = useMemo(() => ordre(item.choix, 11 + i * 3), [item, i]);
  const corrige = rep !== null && conf !== null;
  const pick = choix.find((c) => c.v === rep);
  const juste = rep === item.alt;
  return (
    <div className="split">
      <div className="split-fig">
        <Altimeter alt={item.alt} size="min(100%, 360px)" />
        <span className="mono faint fig-count">
          {i + 1} / {CHECKS.length}
        </span>
      </div>
      <div className="split-side">
        <span className="cap accent">Rappel · noté</span>
        <h2 className="serif q-title">Quelle altitude ?</h2>
        <div className="choices">
          {choix.map((c) => (
            <button
              key={c.v}
              type="button"
              className={`choice mono${rep === c.v ? ' picked' : ''}${corrige && c.v === item.alt ? ' ok' : ''}${corrige && rep === c.v && !juste ? ' bad' : ''}`}
              disabled={corrige}
              onClick={() => (setRep(c.v), signal('tick'))}
            >
              {fmt(c.v)}
            </button>
          ))}
        </div>
        {rep !== null && !corrige && (
          <ConfidencePicker
            value={conf}
            onChange={(c) => {
              setConf(c);
              const ok = rep === item.alt;
              signal(ok ? 'juste' : 'faux');
              setRes((r) => [...r, { juste: ok, conf: c }]);
            }}
          />
        )}
        {corrige && pick && (
          <Verdict
            issue={juste ? 'juste' : 'faux'}
            attendu={fmt(item.alt)}
            ecart={!juste ? `Ta réponse : ${fmt(rep!)}` : conf === 'hasard' ? 'Juste, mais au hasard : il reviendra vite.' : undefined}
            pourquoi={juste ? item.choix[0].pourquoi : pick.pourquoi}
            playKey={i}
            actions={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (i + 1 < CHECKS.length) {
                    setI(i + 1);
                    setRep(null);
                    setConf(null);
                  } else onDone(res);
                }}
              >
                {i + 1 < CHECKS.length ? 'Suivant' : 'Terminer'}
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}

/* ---------- 5. RETENIR (étape « resume ») ---------- */
function Retenir({ resultats, allerEntrainement, rejouer }: { resultats: { juste: boolean; conf: Confiance }[]; allerEntrainement: () => void; rejouer: () => void }) {
  const n = resultats.filter((r) => r.juste).length;
  const surFaux = resultats.filter((r) => !r.juste && r.conf === 'sur').length;
  return (
    <div className="retenir">
      <HoloPanel kicker="À retenir" title="Quatre règles, rien de plus." from="top">
        <ol className="rules">
          <li>
            Lis de la plus lente à la plus rapide : <b>triangle</b> (10 000 ft), puis <b>courte</b> (1 000 ft), puis <b>longue</b> (100 ft).
          </li>
          <li>Courte et large = milliers. Longue = centaines. L’inversion est l’erreur n° 1.</li>
          <li>
            <b>QNH</b> : altitude. <b>QFE</b> : hauteur au-dessus du terrain. <b>1013</b> : niveaux de vol.
          </li>
          <li>Monter le calage fait monter l’altitude indiquée, d’environ 27 ft par hPa près du sol.</li>
        </ol>
        <SourceTag statut="officiel" sources={[SRC.phak]} date={SRC.phak.consulte} />
      </HoloPanel>
      <div className="retenir-side">
        <div className="bilan">
          <span className="cap faint">Rappels</span>
          <span className="mono bilan-n">
            {n} / {resultats.length || 3}
          </span>
          {surFaux > 0 && <span className="bad-text">{surFaux} erreur{surFaux > 1 ? 's' : ''} déclarée{surFaux > 1 ? 's' : ''} « sûr » : priorité de révision.</span>}
        </div>
        <div className="bilan">
          <span className="cap faint">Révisions programmées (simulation)</span>
          <span className="chips">
            {['Demain', 'J+3', 'J+7', 'J+14'].map((d) => (
              <span key={d} className="chip mono">
                {d}
              </span>
            ))}
          </span>
        </div>
        <div className="row-actions">
          <button type="button" className="btn" onClick={allerEntrainement}>
            S’entraîner maintenant
          </button>
          <button type="button" className="btn ghost" onClick={rejouer}>
            Revoir la leçon
          </button>
        </div>
      </div>
    </div>
  );
}
