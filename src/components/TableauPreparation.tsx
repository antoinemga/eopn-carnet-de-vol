// Tableau de préparation (Carnet) : une jauge par épreuve du référentiel EOPN, la tendance sur 14 jours, les points faibles
// et ce qu'il faut faire aujourd'hui. Assemblage repris de la planche 09 du fil Design, branché sur le vrai carnet.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { JarvisCore, Readout } from '../../design/stark/components';
import { JaugeTape, LigneJauge, Tendance, Delta } from '../../design/stark/components/Preparation';
import { signal } from '../../design/stark/feedback';
import { CIBLE, EPREUVES_DE_PLANCHE, FAIBLE_SI, FENETRE, PHASES, type Jauge } from '../../design/stark/preparation';
import { lancerJauge, pourquoiNiveau, usePreparation } from '../engine/usePreparation';

const fr1 = (x: number) =>
  x.toLocaleString('fr-FR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

/** Version compacte en tête de planche : une ligne par épreuve servie par la planche. */
export function PreparationPlanche({ route }: { route: string }) {
  const { jauges, pret } = usePreparation();
  const ids = EPREUVES_DE_PLANCHE[route] ?? [];
  if (!pret || !ids.length) return null;
  return (
    <div className="page prep-page-tete">
      <section className="prep-bandeau prep-planche rise d1" aria-label="Où j’en suis sur les épreuves de cette planche">
        <span className="prep-bandeau-t cap faint">Où j’en suis · échelon 1 à 5, cible {CIBLE}</span>
        {ids.map((id) => {
          const j = jauges.find((x) => x.ref.id === id);
          return j ? <LigneJauge key={id} jauge={j} onLancer={() => lancerJauge(j)} onPourquoi={() => pourquoiNiveau(j)} /> : null;
        })}
      </section>
    </div>
  );
}

export function TableauPreparation() {
  const { jauges, jour } = usePreparation();
  const [choix, setChoix] = useState(jour[0]?.jauge.ref.id ?? 'EOPN-001');
  const choisie = jauges.find((j) => j.ref.id === choix)!;

  const suivies = jauges.filter((j) => j.ref.suivi === 'appli');
  const mesurees = suivies.filter((j) => j.mesure !== 'aucune').length;
  const atteintes = suivies.filter((j) => (j.echelon ?? 0) >= CIBLE).length;
  const minutes = jour.reduce((s, a) => s + a.action.minutes, 0);

  const lancer = (j: Jauge) => {
    if (!j.action) return;
    signal('lock');
    lancerJauge(j);
  };
  const pourquoi = (j: Jauge) => pourquoiNiveau(j);

  // Touches 1 à 3 : lancer l'action du jour correspondante (hors champ de saisie).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable], .jd') || e.metaKey || e.ctrlKey || e.altKey) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < jour.length) lancer(jour[i].jauge);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jour]);

  // Flèches gauche/droite : déplacer la sélection d'une jauge à l'autre (un seul arrêt de tabulation).
  const ordre = PHASES.flatMap((p) => jauges.filter((j) => j.ref.phase === p.id));
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const auClavier = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const i = ordre.findIndex((j) => j.ref.id === id);
    const pas = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!pas) return;
    e.preventDefault();
    const suivante = ordre[(i + pas + ordre.length) % ordre.length].ref.id;
    setChoix(suivante);
    refs.current[suivante]?.focus();
  };

  // Sur écran étroit, le détail est sous les jauges : on l'amène à l'écran sans perdre la jauge de vue.
  const choisir = (id: string) => {
    setChoix(id);
    signal('tick');
    if (window.matchMedia('(max-width: 1100px)').matches)
      requestAnimationFrame(() =>
        document.querySelector('.prep-detail')?.scrollIntoView({
          block: 'nearest',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        }),
      );
  };

  return (
    <div className="prep">
      <header className="prep-tete">
        <div>
          <span className="cap accent">Carnet · préparation aux sélections</span>
          <h2 className="serif prep-h">Où j’en suis, épreuve par épreuve</h2>
          <p className="prep-regle muted">
            Échelon d’entraînement de 1 à 5 sur des exercices approchés : ce n’est pas une note officielle. Cible {CIBLE} : convention de l’appli, aucun seuil
            n’est publié.
          </p>
        </div>
      </header>

      <div className="prep-synth">
        <div className="prep-rel">
          <span className="prep-rel-v mono">
            <Readout valeur={mesurees} format={(v) => String(Math.round(v))} />
            <span className="faint">/{suivies.length}</span>
          </span>
          <span className="cap faint">Épreuves mesurées</span>
        </div>
        <div className="prep-rel">
          <span className="prep-rel-v mono">
            <Readout valeur={atteintes} format={(v) => String(Math.round(v))} />
            <span className="faint">/{suivies.length}</span>
          </span>
          <span className="cap faint">À la cible</span>
        </div>
        <div className="prep-rel alerte">
          <span className="prep-rel-v mono">
            <Readout valeur={minutes} format={(v) => `${Math.round(v)} min`} />
          </span>
          <span className="cap faint">Aujourd’hui</span>
        </div>
      </div>

      <section className="prep-jour" aria-label="À faire aujourd’hui">
        <span className="cap faint">À faire aujourd’hui · dans cet ordre</span>
        <ol>
          {jour.map(({ jauge, action }, i) => (
            <li key={jauge.ref.id} style={{ animationDelay: `${120 + i * 90}ms` }}>
              <span className="prep-jour-n mono">{i + 1}</span>
              <span className="prep-jour-t">
                <strong>{action.type === 'calibrer' ? `Calibrer ${jauge.ref.court}` : action.libelle}</strong>
                <span className="muted">
                  {jauge.ref.court} · {jauge.ref.id} · {action.minutes} min
                </span>
              </span>
              <button type="button" className="btn small press" onClick={() => lancer(jauge)}>
                Lancer <kbd className="mono">{i + 1}</kbd>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <div className="prep-corps">
        <section className="prep-page" aria-label="Jauges par épreuve">
          {PHASES.map((p) => {
            const du = jauges.filter((j) => j.ref.phase === p.id);
            return (
              <div key={p.id} className={`prep-phase ph-${p.id}`}>
                <div className="prep-phase-t">
                  <span className="cap">{p.titre}</span>
                  <span className="mono faint">{p.lieu}</span>
                </div>
                <div className="prep-tapes">
                  {du.map((j) => (
                    <span key={j.ref.id} ref={(el) => void (refs.current[j.ref.id] = el?.querySelector('button') ?? null)} className="prep-tape-c">
                      <JaugeTape
                        jauge={j}
                        index={ordre.indexOf(j)}
                        choisie={j.ref.id === choix}
                        onChoisir={() => choisir(j.ref.id)}
                        tabIndex={j.ref.id === choix ? 0 : -1}
                        onKeyDown={(e) => auClavier(e, j.ref.id)}
                      />
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
          <p className="prep-legende mono faint">
            <span className="lg lg-v" /> échelon <span className="lg lg-h" /> mesure fragile (moins de 30 réponses ou de 3 jours en {FENETRE} j){' '}
            <span className="lg lg-c" /> cible <span className="lg lg-a" /> il y a {FENETRE} jours
          </p>
        </section>

        <Detail key={choisie.ref.id} jauge={choisie} onLancer={() => lancer(choisie)} onPourquoi={() => pourquoi(choisie)} />
      </div>
    </div>
  );
}

function Detail({ jauge, onLancer, onPourquoi }: { jauge: Jauge; onLancer: () => void; onPourquoi: () => void }) {
  const { ref, mesure, echelon, action } = jauge;
  const hors = ref.suivi === 'hors-appli';
  const [etat, setEtat] = useState<'analyse' | 'reponse'>('analyse');
  useEffect(() => {
    const t = setTimeout(() => setEtat('reponse'), 380);
    return () => clearTimeout(t);
  }, []);
  return (
    <aside className="prep-detail" aria-live="polite">
      <div className="prep-detail-a">
        <div className="prep-detail-tete">
          <JarvisCore etat={etat} size={34} />
          <div>
            <span className="mono faint">
              {ref.id} · <span className={`prep-statut s-${ref.statut}`}>{ref.statut === 'officiel' ? 'OFFICIEL' : 'SECONDAIRE'}</span>
            </span>
            <h3 className="prep-detail-h">{ref.nom}</h3>
          </div>
        </div>
        {hors ? (
          <p className="muted prep-detail-p">Se prépare hors de l’appli.</p>
        ) : echelon === null ? (
          <p className="muted prep-detail-p">Pas encore mesuré. Une minute de calibration place ta première marque.</p>
        ) : (
          <div className="prep-detail-v">
            <span className="mono prep-big">
              <Readout valeur={echelon} format={fr1} duree={520} />
              <span className="faint">/5</span>
            </span>
            <Delta jauge={jauge} />
            <span className={`prep-mesure cap m-${mesure}`}>{mesure === 'solide' ? 'Mesure solide' : 'Mesure fragile'}</span>
          </div>
        )}
        {ref.seuil && (
          <p className="mono faint prep-detail-n">
            Repère {ref.seuil.statut} : {ref.seuil.texte}
          </p>
        )}
      </div>

      <div className="prep-detail-b">
        {echelon !== null ? (
          <>
            <span className="cap faint">Échelon moyen par jour · {FENETRE} derniers jours</span>
            <Tendance serie={jauge.serie} largeur={420} hauteur={96} />
            <p className="mono faint prep-detail-n">
              {jauge.tentatives14} réponses sur {jauge.jours14} jours · {jauge.reussite14 === null ? '—' : `${Math.round(jauge.reussite14 * 100)} % justes`} ·{' '}
              {jauge.competences} compétence{jauge.competences > 1 ? 's' : ''}
              {jauge.derniereFois ? ` · dernière fois il y a ${jauge.derniereFois} j` : ' · pratiquée aujourd’hui'}
            </p>
          </>
        ) : (
          <p className="faint prep-detail-p">{hors ? 'Aucune mesure dans l’appli : rien à tracer.' : 'La courbe apparaît après la première séance.'}</p>
        )}
      </div>

      <div className="prep-detail-c">
        {jauge.faibles.length > 0 || jauge.piege ? (
          <ul className="prep-faibles">
            {jauge.faibles.map((f) => (
              <li key={f.cle}>
                <span className="prep-faible-b" style={{ ['--r' as string]: f.reussite }} />
                <span>{f.nom}</span>
                <span className="mono">{Math.round(f.reussite * 100)} %</span>
              </li>
            ))}
            {jauge.piege && (
              <li className="piege">
                <span className="cap">Piège</span>
                <span>{jauge.piege.etiquette}</span>
                <span className="mono">{jauge.piege.fois} fois</span>
              </li>
            )}
          </ul>
        ) : (
          echelon !== null && (
            <p className="faint prep-detail-p">Aucun point faible : toutes les compétences dépassent {Math.round(FAIBLE_SI * 100)} % de réussite.</p>
          )
        )}
        {!hors && (
          <div className="prep-detail-act">
            {action ? (
              <button type="button" className="btn small press" onClick={onLancer}>
                {action.type === 'calibrer' ? 'Calibrer · 1 min' : `${action.libelle} · ${action.minutes} min`}
              </button>
            ) : (
              <span className="cap prep-ok">À jour</span>
            )}
            {echelon !== null && (
              <button type="button" className="btn small ghost press" onClick={onPourquoi}>
                Pourquoi ce niveau ?
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

/** Briefing de l'Accueil : la même liste que le Carnet, pour une seule vérité sur « que faire aujourd'hui ». */
export function AFaireAccueil() {
  const { jour, pret } = usePreparation();
  if (!pret || !jour.length) return null;
  const minutes = jour.reduce((s, a) => s + a.action.minutes, 0);
  return (
    <section className="prep-jour prep-accueil" aria-label="Hors mission, à faire aujourd’hui">
      <span className="cap faint">
        Hors mission · à faire aujourd’hui · {minutes} min · <a href="#carnet">tout le tableau de préparation</a>
      </span>
      <ol>
        {jour.map(({ jauge, action }, i) => (
          <li key={jauge.ref.id} style={{ animationDelay: `${120 + i * 90}ms` }}>
            <span className="prep-jour-n mono">{i + 1}</span>
            <span className="prep-jour-t">
              <strong>{action.type === 'calibrer' ? `Calibrer ${jauge.ref.court}` : action.libelle}</strong>
              <span className="muted">
                {jauge.ref.court} · {jauge.ref.id} · {action.minutes} min
              </span>
            </span>
            <button type="button" className="btn small press" onClick={() => lancerJauge(jauge)}>
              Lancer
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
