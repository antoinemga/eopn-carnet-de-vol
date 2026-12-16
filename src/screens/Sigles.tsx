// « Décodeur de sigles » : le sigle en grand, un mot sous chaque lettre, validation lettre par lettre.
// Série chronométrée de 10 ; le développement et l'unité d'exemple s'affichent après chaque sigle.

import { useEffect, useMemo, useRef, useState } from 'react';
import { DecodeTexte } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { SourceLine } from '../components/ItemView';
import { nomAppareil } from '../components/Unites';
import { REGISTRE } from '../content/registry';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { ESC_EOPN, nomBase } from '../gen/escadrons';
import { affiche, lireSigles, makeSigle, memeMot, SERIE, SIGLES_SKILL, type SigleItem } from '../gen/sigles';
import { localDay } from '../lib/day';
import { go } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './sigles.css';

const RECORD = 'eopn.sigles.meilleur';
const s1 = (ms: number) => (ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

interface Bilan {
  it: SigleItem;
  juste: boolean;
  ms: number;
}

export function SiglesRun({ onExit }: { onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const tous = useMemo(() => lireSigles([...REGISTRE.termes.values()], [...REGISTRE.unites.values()]), []);
  const parti = useRef(false);
  useEffect(() => {
    if (!parti.current) {
      parti.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fin = async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [SIGLES_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('esc-sigles:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const vus = useRef(new Set<string>());
  const tirer = () => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    const e = force || p.echelon;
    let it = makeSigle(tous, e, p.seed);
    for (let k = 1; !p.review && vus.current.has(it.s.sigle) && k <= 12; k++) it = makeSigle(tous, e, (p.seed + k * 7919) >>> 0);
    vus.current.add(it.s.sigle);
    return { it, review: p.review };
  };
  const [cur, setCur] = useState(tirer);
  const [bilans, setBilans] = useState<Bilan[]>([]);
  const n = bilans.length;
  const termine = n >= SERIE;
  const total = bilans.reduce((s, b) => s + b.ms, 0);
  const justes = bilans.filter((b) => b.juste).length;
  const [meilleur] = useState(() => Number(localStorage.getItem(RECORD)) || 0);
  useEffect(() => {
    if (termine && justes >= SERIE - 2 && (!meilleur || total < meilleur)) localStorage.setItem(RECORD, String(total));
  }, [termine, justes, total, meilleur]);

  return (
    <Shell route="escadrons" focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => void fin()}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">
            SIGLES · {justes} JUSTE{justes > 1 ? 'S' : ''} · {s1(total)} S
          </span>
          <span className="mono route-count">
            {Math.min(n + 1, SERIE)}/{SERIE}
          </span>
        </div>
        {termine ? (
          <Recap bilans={bilans} total={total} meilleur={meilleur} onFin={() => void fin()} onFiche={(u) => void closeSeance().then(() => go('escadrons', { unite: u }))} />
        ) : (
          <Decodeur
            key={cur.it.key + n}
            it={cur.it}
            review={cur.review}
            onFini={(juste, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: SIGLES_SKILL,
                itemKey: cur.it.key,
                eopn: ESC_EOPN,
                format: 'association',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: juste ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(SIGLES_SKILL, juste, cur.review);
            }}
            onSuivant={(b) => {
              setBilans((x) => [...x, b]);
              if (n + 1 < SERIE) setCur(tirer());
            }}
          />
        )}
      </div>
    </Shell>
  );
}

function Decodeur({
  it,
  review,
  onFini,
  onSuivant,
}: {
  it: SigleItem;
  review: boolean;
  onFini: (juste: boolean, reponse: string, ms: number, piege?: string) => void;
  onSuivant: (b: Bilan) => void;
}) {
  const [choix, setChoix] = useState<string[]>([]);
  const [suite, setSuite] = useState<string | null>(null);
  const t0 = useRef(performance.now());
  const [ms, setMs] = useState<number | null>(null);
  const k = choix.length;
  const lettresFinies = k >= it.lettres.length;
  const attendSuite = lettresFinies && !!it.suite && suite === null;
  const fini = lettresFinies && !attendSuite;
  const erreurs = choix.filter((c, i) => !memeMot(c, it.lettres[i].bon)).length + (it.suite && suite !== null && suite !== it.suite.bon ? 1 : 0);
  const juste = fini && erreurs === 0;
  const unite = it.sens.unite ? REGISTRE.unites.get(it.sens.unite) : undefined;
  // ETO : l'unité affichée décide du sens ; on la montre avant de répondre.
  const contexte = it.s.sens.length > 1 && unite ? unite : undefined;

  const choisir = (mot: string) => {
    if (lettresFinies) return;
    const bon = memeMot(mot, it.lettres[k].bon);
    signal(bon ? 'tick' : 'faux');
    setChoix([...choix, mot]);
  };

  useEffect(() => {
    if (!fini || ms !== null) return;
    const t = Math.round(performance.now() - t0.current);
    setMs(t);
    signal(juste ? 'juste' : 'faux');
    const fauxStrat = choix.some((c, i) => !memeMot(c, it.lettres[i].bon) && /^stratégiques?$/i.test(c));
    const piege = juste ? undefined : fauxStrat ? 'accord-strategique' : it.s.sigle === 'ETO' ? 'sens-eto' : it.suite && suite !== it.suite.bon ? 'numero-escadron' : 'mot-du-sigle';
    onFini(juste, choix.map(affiche).join(' · ') + (suite ? ` · ${suite}` : ''), t, piege);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fini]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (fini && ms !== null && e.key === 'Enter') {
        e.preventDefault();
        onSuivant({ it, juste, ms });
        return;
      }
      // Pavé : 1, 2, 3 choisissent la tuile de la lettre courante (échelons 1 à 3).
      if (!lettresFinies && !it.melange && /^[1-3]$/.test(e.key)) {
        const t = it.lettres[k]?.tuiles[Number(e.key) - 1];
        if (t) choisir(t);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const utilisees = new Set(choix.map((c) => c.toLowerCase()));
  return (
    <div className="sg">
      <article className="sg-carte">
        <span className="mono sg-kick">
          DÉCODE LE SIGLE · ÉCHELON {it.echelon}
          {review ? ' · REVANCHE' : ''}
        </span>
        {contexte && (
          <p className="sg-contexte">
            Pour l’unité <strong>{contexte.designation.replace(/^ETO /, '')}</strong>
            {(contexte.etat ?? 'actif') !== 'actif' ? ' (en sommeil)' : ''}, {nomBase(contexte.base)}
          </p>
        )}
        <div className="sg-lettres" role="list">
          {it.lettres.map((l, i) => {
            const c = choix[i];
            const ok = c !== undefined && memeMot(c, l.bon);
            return (
              <div key={i} role="listitem" className={`sg-l${i === k && !lettresFinies ? ' cur' : ''}${c === undefined ? '' : ok ? ' ok' : ' bad'}`}>
                <span className="serif sg-lettre">{l.lettre}</span>
                <span className="sg-mot">
                  {c === undefined ? '·' : ok ? affiche(l.bon) : (
                    <>
                      <s>{affiche(c)}</s> {affiche(l.bon)}
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </article>

      {!lettresFinies &&
        (it.melange ? (
          <div className="sg-tuiles sg-melange" role="group" aria-label={`Mot pour la lettre ${it.lettres[k].lettre}`}>
            {it.melange.map((t, i) => (
              <button key={t + i} type="button" className="sg-t press" disabled={utilisees.has(t.toLowerCase())} onClick={() => choisir(t)}>
                {affiche(t)}
              </button>
            ))}
          </div>
        ) : (
          <div className="sg-tuiles" role="group" aria-label={`Mot pour la lettre ${it.lettres[k].lettre}`}>
            {it.lettres[k].tuiles.map((t, i) => (
              <button key={t} type="button" className="sg-t press" onClick={() => choisir(t)}>
                <span className="mono faint">{i + 1}</span> {affiche(t)}
              </button>
            ))}
          </div>
        ))}

      {attendSuite && it.suite && (
        <div className="sg-suite">
          <span className="cap accent">{it.suite.question}</span>
          <div className="sg-tuiles">
            {it.suite.choix.map((c) => (
              <button key={c} type="button" className="sg-t press" onClick={() => (setSuite(c), signal(c === it.suite!.bon ? 'tick' : 'faux'))}>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {fini && ms !== null && (
        <section className={`sg-revele${juste ? ' ok' : ' bad'}`}>
          <span className="mono sg-verdict">
            {juste ? 'JUSTE' : `${erreurs} ERREUR${erreurs > 1 ? 'S' : ''}`} · {s1(ms)} S
          </span>
          <p className="serif sg-dev">
            <span className="sg-dev-sigle">{it.s.sigle}</span> <DecodeTexte texte={it.sens.developpe} duree={480} />
          </p>
          {it.suite && <p className="sg-note">Ici, 36 est le numéro de l’escadron : on dit « le 36e EDCA Berry ».</p>}
          {/^stratégiques?$/i.test(it.lettres.at(-1)!.bon) && (
            <p className="sg-note">Escadron : « stratégique » au singulier (ERVTS). Escadre : « stratégiques » au pluriel (EARTS).</p>
          )}
          {it.s.sigle === 'ETO' && <p className="sg-note">ETO a deux sens : transformation opérationnelle au 2/61 Franche-Comté, transition opérationnelle au 2/8 Nice.</p>}
          {unite && (
            <p className="sg-ex">
              <span className="mono faint">EXEMPLE</span> {unite.designation} · {nomBase(unite.base)}
              {unite.appareils.length ? ` · ${unite.appareils.map(nomAppareil).join(', ')}` : ''}
              {(unite.etat ?? 'actif') !== 'actif' ? ' · en sommeil' : ''}
            </p>
          )}
          <SourceLine ids={it.s.sources} />
          <button type="button" className="btn" autoFocus onClick={() => onSuivant({ it, juste, ms })}>
            Suivant
            <Icon d={ICON_PATHS.fleche} size={18} width={2} />
          </button>
        </section>
      )}
    </div>
  );
}

function Recap({ bilans, total, meilleur, onFin, onFiche }: { bilans: Bilan[]; total: number; meilleur: number; onFin: () => void; onFiche: (unite: string) => void }) {
  const justes = bilans.filter((b) => b.juste).length;
  return (
    <div className="sg sg-recap">
      <section className="sg-carte">
        <span className="mono sg-kick">SÉRIE TERMINÉE</span>
        <p className="serif sg-score">
          {justes}/{bilans.length} · {s1(total)} s
        </p>
        <p className="mono faint">
          {meilleur ? (total < meilleur && justes >= SERIE - 2 ? `NOUVEAU RECORD (ANCIEN : ${s1(meilleur)} S)` : `RECORD : ${s1(meilleur)} S`) : justes >= SERIE - 2 ? 'PREMIER RECORD ENREGISTRÉ' : 'RECORD À PARTIR DE 8 JUSTES SUR 10'}
        </p>
      </section>
      <ul className="sg-liste">
        {bilans.map((b) => (
          <li key={b.it.key} className={b.juste ? 'ok' : 'bad'}>
            <span className="mono sg-l-sigle">{b.it.s.sigle}</span>
            <span>{b.it.sens.developpe}</span>
            {b.it.sens.unite && (
              <button type="button" className="sg-fiche" onClick={() => onFiche(b.it.sens.unite!)}>
                Fiche
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="sg-recit">
        <span className="mono faint">À DIRE À L’ORAL</span> Un sigle se lit dans l’ordre : le type d’unité (escadron, escadre, école, centre), puis sa mission. Pour un escadron noté 1/4, le premier nombre est son rang dans l’escadre, le second le numéro de l’escadre.
      </p>
      <button type="button" className="btn" onClick={onFin}>
        Débriefing
        <Icon d={ICON_PATHS.fleche} size={18} width={2} />
      </button>
    </div>
  );
}
