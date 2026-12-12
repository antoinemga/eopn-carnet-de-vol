import { useMemo, useState } from 'react';
import { useCarnet } from '../engine/carnet';
import { planMission, type Duree } from '../engine/mission';
import { dueRevisions, streak } from '../engine/state';
import { MODULES } from '../engine/types';
import { localDay, longDate } from '../lib/day';
import { go } from '../lib/router';
import { ModeSwitch, Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { prepareMission } from './Vol';
import './accueil.css';

const DUREES: Duree[] = [8, 15, 25];

export function Accueil() {
  const { mode, etats, reglages, setReglages } = useCarnet();
  const quiz = mode === 'entrainer';
  const [duree, setDuree] = useState<Duree>(reglages.dureeDefaut);
  const today = localDay();
  const plan = useMemo(() => planMission(duree, etats, today), [duree, etats, today]);
  const due = MODULES.reduce((n, m) => n + dueRevisions(etats[m], today).length, 0);
  const jours = Array.from(new Set(MODULES.flatMap((m) => etats[m].jours))).sort();
  const serie = streak(jours, today);
  const doneToday = jours.includes(today);
  const exportAge = reglages.dernierExport ? Math.floor((Date.now() - reglages.dernierExport) / 86_400_000) : null;
  const needExport = jours.length >= 3 && (exportAge === null || exportAge >= 7);

  const decoller = () => {
    prepareMission(duree);
    if (duree !== reglages.dureeDefaut) setReglages({ dureeDefaut: duree });
    go('vol');
  };

  return (
    <Shell route="accueil">
      <section className="hero" aria-label="Couverture">
        <div className="hero-photo">
          <picture>
            <img
              src={reglages.theme === 'nuit' ? './img/hero-nuit.webp' : './img/hero-jour.webp'}
              alt="Rafale C de l'armée de l'Air et de l'Espace en virage serré, postcombustion allumée"
              className="hero-img"
            />
          </picture>
          <div className="hero-mask" aria-hidden="true" />
          <svg className="hero-reticle" viewBox="0 0 1440 470" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            <g fill="none" stroke="var(--accent)" strokeWidth="1.2">
              <circle className="draw" style={{ ['--len' as string]: 400 }} cx="1151" cy="282" r="62" />
              <path className="draw" style={{ ['--len' as string]: 200 }} d="M1151 200 V364 M1069 282 H1233" opacity="0.8" />
              <path className="draw" style={{ ['--len' as string]: 600, animationDelay: '.6s' }} d="M1107 238 L1047 178 H821" />
            </g>
            <circle className="hero-ring" cx="1151" cy="282" r="62" fill="none" stroke="var(--accent)" strokeWidth="1" />
          </svg>
          <div className="hero-tag mono fadein" aria-hidden="true">
            <div className="accent">RAFALE C · 113-GU</div>
            <div>POSTCOMBUSTION · 2 × M88</div>
          </div>
        </div>

        <div className="hero-copy">
          <div className="rise kicker">
            <span className="serif kicker-num">01</span>
            <span className="kicker-sep" aria-hidden="true" />
            <span className="mono accent kicker-txt">{quiz ? 'MISSION DU JOUR · BRIEFING' : 'QUARTIER LIBRE · EXPLORATION'}</span>
          </div>
          <h1 className="serif hero-h rise d1">
            {quiz ? (
              <>
                Plein gaz,
                <br />
                pilote.
              </>
            ) : (
              <>
                Le hangar
                <br />
                est ouvert.
              </>
            )}
          </h1>
          <p className="hero-lead rise d2">
            {quiz
              ? `${plan.length} étapes, ${duree} minutes, un débriefing à la fin. Chaque étape vise une épreuve réelle des sélections.`
              : 'Aucun chrono, aucune note. Prends le manche et regarde les cadrans réagir, ou révise les méthodes de calcul rapide.'}
          </p>
          <div className="hero-mobile-mode rise d2">
            <ModeSwitch compact />
          </div>
          {quiz ? (
            <div className="hero-actions rise d3">
              <button type="button" className="btn" onClick={decoller}>
                {doneToday ? 'Redécoller' : 'Décoller'}
                <Icon d={ICON_PATHS.fleche} size={20} width={2} />
              </button>
              <div className="duree" role="radiogroup" aria-label="Durée de la mission">
                {DUREES.map((d) => (
                  <button key={d} type="button" role="radio" aria-checked={d === duree} className={`mono duree-b${d === duree ? ' on' : ''}`} onClick={() => setDuree(d)}>
                    {d}
                    <span> MIN</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="hero-actions rise d3">
              <a className="btn" href="#cockpit">
                Prendre le manche
                <Icon d={ICON_PATHS.fleche} size={20} width={2} />
              </a>
            </div>
          )}
        </div>
        <p className="credit mono">Photo : Ank Kumar · CC BY-SA 4.0 · Wikimedia Commons · retouche colorimétrique</p>
      </section>

      <section className="home-body">
        {quiz ? (
          <>
            <SectionHead
              title="Plan de vol du jour"
              caption={longDate()}
              right={
                <span>
                  {due > 0 ? <span className="accent">{due} À REVOIR · </span> : null}
                  SÉRIE {serie} J
                </span>
              }
            />
            <div className="legs">
              <span className="legs-line" aria-hidden="true" />
              {plan.map((l, i) => (
                <button key={l.kind} type="button" className={`leg card rise d${i + 2}`} onClick={decoller}>
                  <span className="leg-diamond" aria-hidden="true" />
                  <span className="mono leg-meta">
                    <span>{l.wp}</span>
                    <span>{l.minutes} MIN</span>
                  </span>
                  <span className="serif leg-name">{l.name}</span>
                  <span className="leg-what">{l.what}</span>
                  <span className="cap leg-pillar">
                    {l.pillar} · {l.eopn.join(' · ')}
                  </span>
                </button>
              ))}
            </div>
            <div className="levels">
              <Level label="Calcul mental" etat={etats.maths} skills={['add', 'mul', 'div', 'frac', 'pct']} />
              <Level label="Problèmes" etat={etats.maths} skills={['conv', 'vdt', 'r3', 'multi']} />
              <Level label="Cadrans" etat={etats.instruments} skills={['alt', 'spd', 'hdg', 'vs', 'turn', 'att']} />
              <Level label="Carte" etat={etats.carte} skills={['loc', 'ident', 'dist', 'cap', 'temps']} />
              {needExport && (
                <a className="levels-save" href="#carnet">
                  <span className="cap accent">Sauvegarde</span>
                  <span>{exportAge === null ? 'Aucune sauvegarde encore' : `Dernière il y a ${exportAge} jours`} : exporte ta progression.</span>
                </a>
              )}
            </div>
          </>
        ) : (
          <>
            <SectionHead title="Quartier libre" caption="Pas de chrono, pas de note" right="2 PLANCHES À EXPLORER" />
            <div className="mods">
              <a className="mod card lock-hover" href="#cockpit">
                <span className="serif mod-num">03</span>
                <span className="mod-ill" aria-hidden="true">
                  <MiniGauges />
                </span>
                <span className="mod-foot">
                  <span className="serif mod-name">Cockpit</span>
                  <span className="mod-what">Prends le manche, regarde les six cadrans réagir, touche-les pour les comprendre.</span>
                </span>
              </a>
              <a className="mod card lock-hover" href="#calcul">
                <span className="serif mod-num">02</span>
                <span className="mod-ill mono" aria-hidden="true">
                  <span className="mod-calc">
                    25 × 48
                    <br />= 1 200
                  </span>
                </span>
                <span className="mod-foot">
                  <span className="serif mod-name">Méthodes de calcul</span>
                  <span className="mod-what">Les astuces de calcul mental et les conversions de l'aviation, expliquées pas à pas.</span>
                </span>
              </a>
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}

function Level({ label, etat, skills }: { label: string; etat: { skills: Record<string, { echelon: number; n: number }> }; skills: string[] }) {
  const seen = skills.filter((s) => etat.skills[s]);
  const avg = seen.length ? seen.reduce((a, s) => a + etat.skills[s].echelon, 0) / seen.length : 1;
  const n = seen.reduce((a, s) => a + etat.skills[s].n, 0);
  return (
    <div className="level">
      <span className="level-top">
        <span className="cap">{label}</span>
        <span className="mono muted">ÉCHELON {avg.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / 5</span>
      </span>
      <span className="level-bar">
        <span style={{ width: `${((avg - 1) / 4) * 100}%` }} />
      </span>
      <span className="mono faint level-n">{n} RÉPONSES</span>
    </div>
  );
}

function MiniGauges() {
  return (
    <svg viewBox="0 0 300 110" width="100%" height="100%">
      {[50, 150, 250].map((cx, i) => (
        <g key={cx}>
          <circle cx={cx} cy="55" r="44" fill="#0E0F11" stroke="var(--rule2)" />
          <circle cx={cx} cy="55" r="36" fill="none" stroke="var(--steel)" strokeDasharray="1 5.2" strokeWidth="6" opacity=".6" />
          <path d={`M${cx} 55 L${cx + [22, -14, 4][i]} ${55 - [18, 26, -30][i]}`} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx={cx} cy="55" r="4" fill="var(--accent)" />
        </g>
      ))}
    </svg>
  );
}
