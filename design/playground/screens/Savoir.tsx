import { useMemo, useState } from 'react';
import { Readout, telemetrie } from '../../stark/components';
import { signal } from '../../stark/feedback';
import { SECTEURS, type Noeud, type Secteur } from '../data/contenu';

// Accueil Découvrir : la carte de tout ce qui se découvre. Un point par leçon, fiche d'appareil ou unité :
// plein = lu, demi = entamé, creux = jamais ouvert. Un secteur s'ouvre en liste, avec « Reprendre » sur le prochain non lu.

export function Savoir() {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [survol, setSurvol] = useState<{ s: string; n: Noeud } | null>(null);
  const tous = SECTEURS.flatMap((s) => s.noeuds);
  const lus = tous.filter((n) => n.lu === 'lu').length;
  const sec = SECTEURS.find((s) => s.id === ouvert) ?? null;
  return (
    <div className="sv">
      <header className="sv-tete">
        <div>
          <span className="cap accent">Découvrir · carte du contenu</span>
          <h2 className="serif sv-h">Tout ce qui se découvre, et ce que tu as déjà vu.</h2>
        </div>
        <div className="sv-total">
          <span className="mono sv-total-v">
            <Readout valeur={lus} format={(v) => String(Math.round(v))} />
            <span className="faint">/{tous.length}</span>
          </span>
          <span className="cap faint">découverts</span>
          <span className="mono faint sv-ex">ÉTAT « LU » : EXEMPLE</span>
        </div>
      </header>

      <div className="sv-legende mono faint">
        <span>
          <i className="sv-pt lu" /> lu
        </span>
        <span>
          <i className="sv-pt entame" /> entamé
        </span>
        <span>
          <i className="sv-pt neuf" /> jamais ouvert
        </span>
        <span className="sv-survol" aria-live="polite">
          {survol ? `${SECTEURS.find((s) => s.id === survol.s)?.titre} · ${survol.n.titre}` : 'Survole un point pour lire son titre'}
        </span>
      </div>

      <div className="sv-grille">
        {SECTEURS.map((s, i) => (
          <SecteurCarte
            key={s.id}
            s={s}
            i={i}
            ouvert={ouvert === s.id}
            onOuvrir={() => (setOuvert(ouvert === s.id ? null : s.id), signal('tick'))}
            onSurvol={(n) => setSurvol(n ? { s: s.id, n } : null)}
          />
        ))}
      </div>

      {sec && <Liste s={sec} />}
    </div>
  );
}

function SecteurCarte({
  s,
  i,
  ouvert,
  onOuvrir,
  onSurvol,
}: {
  s: Secteur;
  i: number;
  ouvert: boolean;
  onOuvrir: () => void;
  onSurvol: (n: Noeud | null) => void;
}) {
  const lus = s.noeuds.filter((n) => n.lu === 'lu').length;
  const part = lus / s.noeuds.length;
  return (
    <button type="button" className={`sv-sec press${ouvert ? ' on' : ''}`} style={{ ['--i' as string]: i }} onClick={onOuvrir} aria-expanded={ouvert}>
      <span className="sv-sec-t">
        <span className="sv-sec-n">{s.titre}</span>
        <span className="mono sv-sec-c">
          {lus}/{s.noeuds.length}
        </span>
      </span>
      <span className="sv-sec-s faint">{s.sous}</span>
      <span className="sv-pts" onMouseLeave={() => onSurvol(null)}>
        {s.noeuds.map((n, k) => (
          <i key={n.id} className={`sv-pt ${n.lu}`} style={{ ['--k' as string]: k }} onMouseEnter={() => onSurvol(n)} />
        ))}
      </span>
      <span className="sv-sec-b" aria-hidden="true">
        <span style={{ width: `${part * 100}%` }} />
      </span>
    </button>
  );
}

function Liste({ s }: { s: Secteur }) {
  const suivant = useMemo(() => s.noeuds.find((n) => n.lu === 'entame') ?? s.noeuds.find((n) => n.lu === 'neuf'), [s]);
  return (
    <section className="sv-liste" aria-label={s.titre}>
      <div className="sv-liste-t">
        <span className="cap">{s.titre}</span>
        {suivant && (
          <button type="button" className="btn small press" onClick={() => telemetrie(`Reprise · ${suivant.titre}`, 'ok')}>
            Reprendre : {suivant.titre.length > 42 ? `${suivant.titre.slice(0, 40)}…` : suivant.titre}
          </button>
        )}
      </div>
      <ol>
        {s.noeuds.map((n) => (
          <li key={n.id} className={n.lu}>
            <i className={`sv-pt ${n.lu}`} />
            <span>{n.titre}</span>
            <span className="mono faint">
              {[
                n.niveau ? `niv. ${n.niveau}` : '',
                n.minutes ? `${n.minutes} min` : '',
                n.eopn
                  .slice(0, 2)
                  .map((e) => e.slice(5))
                  .join(' · '),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
