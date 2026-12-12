// Sprint de comparaison de chaînes (générateur, spec du fil Épreuves) : identiques ou différentes, 60 s.
// Aucun retour pendant l'effort ; le bilan montre où se cachaient les différences ratées. Approximation : le test exact n'est pas publié.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { COMPARAISON_SKILL, COMPARAISON_SKILLS, bilan, justeListe, makeSprint, piege, piegeListe, tiers, type CompItem, type CompSprint, type DiffType, type Paire } from '../gen/comparaison';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './codage.css';
import './comparaison.css';
import './vol.css';

interface Essai {
  it: CompItem;
  rep: string;
  sel?: number[]; // mode liste : paires touchées
  ok: boolean;
  t: number;
  piege?: string;
}

/** Une chaîne en cases de largeur fixe : les caractères des deux lignes tombent l'un sous l'autre. */
export function Chaine({ s, marque, petite }: { s: string; marque?: number[]; petite?: boolean }) {
  return (
    <span className={`cmp-ch${petite ? ' petite' : ''}`} aria-label={s}>
      {[...s].map((c, k) => (
        <span key={k} className={`cmp-c${c === ' ' ? ' sp' : ''}${marque?.includes(k) ? ' ecart' : ''}`}>
          {c === ' ' ? ' ' : c}
        </span>
      ))}
    </span>
  );
}

/** Cases à surligner dans a et b pour montrer une différence. */
export function marques(p: Paire): { a: number[]; b: number[] } {
  if (!p.diff) return { a: [], b: [] };
  const i = p.diff.pos;
  if (p.diff.type === 'transposition') return { a: [i, i + 1], b: [i, i + 1] };
  if (p.diff.type === 'omission') return p.b.length < p.a.length ? { a: [i], b: [] } : { a: [], b: [i] };
  return { a: [i], b: [i] };
}

export function ComparaisonRun({ route, onExit, dureeS = 60 }: { route: Route; onExit: () => void; dureeS?: number }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[COMPARAISON_SKILL]?.echelon ?? 1);
  const sp = useMemo(() => makeSprint(echelon, newSeed()), [echelon]);
  const liste = sp.p.mode === 'liste';
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [i, setI] = useState(0);
  const [essais, setEssais] = useState<Essai[]>([]);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(0);
  const started = useRef(false);
  const it = sp.item(i);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === 'go' && !t0.current) t0.current = Date.now();
    if (phase !== 'go') return;
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, [phase]);

  const ecoule = phase === 'go' && t0.current ? (now - t0.current) / 1000 : 0;
  const reste = Math.max(0, dureeS - ecoule);

  const terminer = useCallback(
    (l: Essai[]) => {
      if (l.length === 0) {
        void closeSeance().then(onExit);
        return;
      }
      setPhase('fin');
      const justes = l.filter((e) => e.ok).length;
      const b = bilan(sp.p, l.length, justes, dureeS);
      const freq = new Map<string, number>();
      l.forEach((e) => e.piege && freq.set(e.piege, (freq.get(e.piege) ?? 0) + 1));
      const pg = [...freq.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
      record({
        module: 'banque',
        skill: COMPARAISON_SKILL,
        itemKey: sp.key,
        eopn: COMPARAISON_SKILLS[COMPARAISON_SKILL].eopn,
        format: 'sprint',
        echelon: sp.echelon,
        seed: sp.seed,
        reponse: `${justes}/${l.length}`,
        resultat: b.precision >= 0.85 ? 'juste' : 'faux',
        tempsMs: dureeS * 1000,
        revision: false,
        ...(pg ? { piege: pg } : {}),
        sprint: { tentes: l.length, justes, debit: Math.round(b.debit * 10) / 10, monte: b.monte, descend: b.descend },
      });
      signal('fin');
    },
    [sp, dureeS, record, closeSeance, onExit],
  );

  useEffect(() => {
    if (phase === 'go' && reste <= 0) terminer(essais);
  }, [phase, reste, essais, terminer]);

  const [sel, setSel] = useState<number[]>([]);
  const repondre = useCallback(
    (rep: string) => {
      if (phase !== 'go') return;
      const t = (Date.now() - t0.current) / 1000;
      const e: Essai = liste
        ? { it, rep: String(sel.length), sel, ok: justeListe(it, sel), t, piege: piegeListe(it, sel) }
        : { it, rep, ok: rep === it.reponse, t, piege: piege(it, rep) };
      setEssais((l) => [...l, e]);
      setSel([]);
      setI((k) => k + 1);
    },
    [phase, it, liste, sel],
  );
  const basculer = useCallback((k: number) => setSel((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k])), []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (phase === 'pret' && (e.key === 'Enter' || e.key === ' ')) return (e.preventDefault(), setPhase('go'));
      if (phase !== 'go' || e.repeat) return;
      if (!liste && e.key === 'ArrowLeft') repondre('identiques');
      else if (!liste && e.key === 'ArrowRight') repondre('differentes');
      else if (liste && /^[1-5]$/.test(e.key)) basculer(Number(e.key) - 1);
      else if (liste && e.key === 'Enter') repondre('');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [phase, liste, repondre, basculer]);

  const fermer = async () => {
    await closeSeance();
    onExit();
  };

  return (
    <Shell route={route} focus>
      <div className={`vol cmp-run${phase === 'go' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => (phase === 'go' ? terminer(essais) : fermer())}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">COMPARAISON · ÉCH. {sp.echelon}</span>
          <span className={`mono route-count${reste < 10 && phase === 'go' ? ' late' : ''}`}>{phase === 'fin' ? 'FIN' : `${Math.ceil(phase === 'go' ? reste : dureeS)} S`}</span>
        </div>

        {phase === 'pret' && (
          <div className="cmp-pret rise">
            <h2 className="serif run-q">{liste ? 'Touche les paires différentes.' : 'Identiques ou différentes ?'}</h2>
            <p className="feedback-text">
              {liste
                ? 'Cinq paires par écran. Touche chaque paire qui n’est pas exactement identique, puis valide. Aucune, c’est possible.'
                : 'Une paire à la fois. Une seule différence suffit : un caractère sosie (O et 0), deux caractères inversés, un caractère en trop ou en moins.'}{' '}
              Aucun retour pendant {dureeS} secondes.
            </p>
            <div className="cmp-ex" aria-hidden="true">
              <Chaine s="F-HBXC" petite />
              <Chaine s="F-HBXG" petite marque={[5]} />
              <span className="mono muted">EXEMPLE · C ET G EN 6E POSITION · DIFFÉRENTES</span>
            </div>
            <div className="launch-row">
              <button type="button" className="btn" onClick={() => setPhase('go')}>
                Démarrer
                <Icon d={ICON_PATHS.fleche} size={20} width={2} />
              </button>
            </div>
            <p className="mono muted cmp-touches">{liste ? 'CLAVIER : 1 À 5 POUR MARQUER UNE PAIRE · ENTRÉE POUR VALIDER' : 'CLAVIER : ← IDENTIQUES · → DIFFÉRENTES'}</p>
          </div>
        )}

        {phase === 'go' && !liste && (
          <div className="cmp-jeu" key={i}>
            <div className="cmp-paire">
              <div className="cmp-pile">
                <Chaine s={it.paires[0].a} />
                <Chaine s={it.paires[0].b} />
              </div>
            </div>
            <div className="cmp-choix">
              <button type="button" className="cmp-btn" onPointerDown={(e) => (e.preventDefault(), repondre('identiques'))}>
                <span className="mono muted">←</span> Identiques
              </button>
              <button type="button" className="cmp-btn" onPointerDown={(e) => (e.preventDefault(), repondre('differentes'))}>
                Différentes <span className="mono muted">→</span>
              </button>
            </div>
            <p className="mono muted cod-note">AUCUN RETOUR PENDANT LE SPRINT · {essais.length} PAIRE{essais.length > 1 ? 'S' : ''}</p>
          </div>
        )}

        {phase === 'go' && liste && (
          <div className="cmp-jeu" key={i}>
            <ol className="cmp-liste">
              {it.paires.map((p, k) => (
                <li key={k}>
                  <button type="button" className={`cmp-ligne${sel.includes(k) ? ' on' : ''}`} aria-pressed={sel.includes(k)} onPointerDown={(e) => (e.preventDefault(), basculer(k))}>
                    <span className="mono muted cmp-n">{k + 1}</span>
                    <Chaine s={p.a} petite />
                    <Chaine s={p.b} petite />
                    <span className="mono cmp-marque">{sel.includes(k) ? 'DIFFÉRENTE' : ''}</span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="launch-row cmp-valider">
              <button type="button" className="btn" onPointerDown={(e) => (e.preventDefault(), repondre(''))}>
                Valider · {sel.length} marquée{sel.length > 1 ? 's' : ''}
              </button>
            </div>
            <p className="mono muted cod-note">AUCUN RETOUR PENDANT LE SPRINT · {essais.length} LISTE{essais.length > 1 ? 'S' : ''}</p>
          </div>
        )}

        {phase === 'fin' && <Bilan essais={essais} sp={sp} dureeS={dureeS} onFin={fermer} />}
      </div>
    </Shell>
  );
}

const TYPE_NOM: Record<DiffType, string> = {
  proche: 'Caractère sosie (O/0, S/5, B/8…)',
  transposition: 'Deux caractères inversés',
  omission: 'Caractère en trop ou en moins',
  tres: 'Caractère remplacé',
};

function Bilan({ essais, sp, dureeS, onFin }: { essais: Essai[]; sp: CompSprint; dureeS: number; onFin: () => void }) {
  const justes = essais.filter((e) => e.ok).length;
  const b = bilan(sp.p, essais.length, justes, dureeS);
  const liste = sp.p.mode === 'liste';
  const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  // Paire par paire (exact dans les deux modes) : touchée = jugée différente
  const touchee = (e: Essai, k: number) => (liste ? !!e.sel?.includes(k) : e.rep === 'differentes');
  const parType = new Map<DiffType, { n: number; rate: number }>();
  const parTiers = [0, 0, 0];
  let fa = 0;
  let om = 0;
  for (const e of essais)
    e.it.paires.forEach((p, k) => {
      const t = touchee(e, k);
      if (!p.diff) {
        if (t) fa++;
        return;
      }
      const x = parType.get(p.diff.type) ?? { n: 0, rate: 0 };
      x.n++;
      if (!t) {
        x.rate++;
        om++;
        parTiers[tiers(p)]++;
      }
      parType.set(p.diff.type, x);
    });
  const pire = [...parType.entries()].filter(([, v]) => v.rate > 0).sort((x, y) => y[1].rate / y[1].n - x[1].rate / x[1].n)[0];
  const fautes = essais.filter((e) => !e.ok);
  const totTiers = parTiers.reduce((a, c) => a + c, 0);

  return (
    <div className="cod-bilan rise">
      <h2 className="serif run-q">{b.monte ? 'Échelon suivant en vue.' : b.descend ? 'Trop d’erreurs : on ralentit.' : 'Sprint enregistré.'}</h2>
      <div className="cod-kpi">
        <div>
          <span className="mono muted">DÉBIT</span>
          <b className="serif">{fmt(b.debit)}</b>
          <span className="mono muted">{liste ? 'LISTES EXACTES' : 'PAIRES JUSTES'} / MIN · CIBLE {fmt(b.seuil)}</span>
        </div>
        <div>
          <span className="mono muted">PRÉCISION</span>
          <b className="serif">{Math.round(b.precision * 100)} %</b>
          <span className="mono muted">
            {justes}/{essais.length} · CIBLE 95 %
          </span>
        </div>
        <div>
          <span className="mono muted">FAUSSES ALARMES</span>
          <b className="serif">{fa}</b>
          <span className="mono muted">{liste ? 'PAIRES IDENTIQUES TOUCHÉES' : '« DIFFÉRENTES » À TORT'}</span>
        </div>
        <div>
          <span className="mono muted">DIFFÉRENCES RATÉES</span>
          <b className="serif">{om}</b>
          <span className="mono muted">{liste ? 'PAIRES DIFFÉRENTES NON TOUCHÉES' : '« IDENTIQUES » À TORT'}</span>
        </div>
      </div>

      {parType.size > 0 && (
        <>
          <span className="mono muted cod-sub">DIFFÉRENCES VUES, PAR TYPE</span>
          <div className="cmp-types">
            {[...parType.entries()].map(([t, v]) => (
              <div key={t} className={`cmp-type${pire?.[0] === t ? ' pire' : ''}`}>
                <span>{TYPE_NOM[t]}</span>
                <span className="cmp-jauge">
                  <span style={{ width: `${(100 * (v.n - v.rate)) / v.n}%` }} />
                </span>
                <span className="mono">
                  {v.n - v.rate}/{v.n} VUES
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {totTiers > 0 && (
        <>
          <span className="mono muted cod-sub">OÙ SE CACHAIENT LES DIFFÉRENCES RATÉES</span>
          <div className="cmp-tiers">
            {['Début', 'Milieu', 'Fin'].map((n, k) => (
              <div key={n} className={parTiers[k] === Math.max(...parTiers) ? 'max' : ''}>
                <b className="serif">{parTiers[k]}</b>
                <span className="mono muted">{n.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {fautes.length > 0 && (
        <>
          <span className="mono muted cod-sub">{liste ? 'LES PAIRES MAL JUGÉES, DIFFÉRENCE SURLIGNÉE' : 'TES ERREURS, DIFFÉRENCE SURLIGNÉE'}</span>
          <ul className="cmp-fautes">
            {fautes.slice(0, liste ? 4 : 6).map((e, k) => (
              <li key={k}>
                <div className={`cmp-f-paires${liste ? ' grille' : ''}`}>
                  {e.it.paires.map((p, j) => {
                    const t = touchee(e, j);
                    if (liste && !!p.diff === t) return null; // en liste, seules les paires mal jugées
                    const m = marques(p);
                    return (
                      <div key={j} className="cmp-f-p">
                        <Chaine s={p.a} marque={m.a} petite />
                        <Chaine s={p.b} marque={m.b} petite />
                        {liste && <span className="mono muted cmp-f-l">{p.diff ? `RATÉE · ${TYPE_NOM[p.diff.type].toUpperCase()}` : 'IDENTIQUES, TOUCHÉE À TORT'}</span>}
                      </div>
                    );
                  })}
                </div>
                {!liste && (
                  <span className="mono">
                    tu as dit <b className="bad">{e.rep === 'differentes' ? 'différentes' : 'identiques'}</b>
                    {e.it.paires[0].diff ? ` · ${TYPE_NOM[e.it.paires[0].diff.type].toLowerCase()}` : ' · elles étaient identiques'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="feedback-text attention">
        {pire?.[0] === 'proche'
          ? 'Les sosies t’échappent : compare caractère par caractère dans les zones mêlant lettres et chiffres, c’est là qu’O et 0, S et 5, B et 8 se cachent.'
          : pire?.[0] === 'transposition'
            ? 'Les inversions t’échappent : ton œil reconnaît les bons caractères mais pas leur ordre. Compare par paquets de 2 ou 3 caractères, pas par mots entiers.'
            : totTiers > 0 && parTiers[2] === Math.max(...parTiers)
              ? 'Tes ratés sont en fin de chaîne : tu décides avant d’avoir fini de lire. Va jusqu’au dernier caractère avant de répondre.'
              : fa > om
                ? 'Tu vois des différences qui n’existent pas : un seul passage attentif, de gauche à droite, puis décide sans relire.'
                : 'Méthode : découpe chaque chaîne en paquets de 3 ou 4 caractères et compare paquet par paquet, de gauche à droite, en un seul passage.'}
      </p>
      <p className="source-line mono">APPROXIMATION D’ENTRAÎNEMENT : LE CONTENU EXACT DU TEST N’EST PAS PUBLIÉ · SEUILS PROVISOIRES</p>
      <button type="button" className="btn" onClick={onFin}>
        Terminer
      </button>
    </div>
  );
}
