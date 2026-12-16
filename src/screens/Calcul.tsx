import { useState } from 'react';
import { SkillChips, SkillTable } from '../components/Skills';
import { useCarnet } from '../engine/carnet';
import { MENTAL, PROBLEMS, SKILLS, makeMathItem, type MathItem, type MathSkill } from '../gen/maths';
import { newSeed } from '../lib/rng';
import { Shell, SectionHead } from '../shell/Shell';
import { BanqueDomaine, LeconsDomaine } from '../components/ContenuDomaine';
import { BanqueRun, LeconRun } from './Labo';
import { Icon, ICON_PATHS } from '../shell/icons';
import { FreeRun } from './FreeRun';
import { CalculTeteRun } from './CalculTete';
import { TETE_LECON, TETE_SKILL } from '../gen/calcultete';
import { consumeParam } from '../lib/router';
import { REGISTRE } from '../content/registry';
import './calcul.css';

interface Methode {
  skill: MathSkill;
  titre: string;
  regles: { nom: string; ex: string }[];
}

// Exemples recalculés à la main et vérifiés : chaque égalité est exacte, sauf mention « environ ».
const METHODES: Methode[] = [
  {
    skill: 'add',
    titre: 'Arrondir puis corriger',
    regles: [
      { nom: 'Ajouter un nombre rond, puis rendre la différence', ex: '487 + 296 = 487 + 300 − 4 = 783' },
      { nom: 'Complément à 1 000 : chaque chiffre à 9, le dernier à 10', ex: '1 000 − 387 = 613' },
    ],
  },
  {
    skill: 'mul',
    titre: 'Décomposer',
    regles: [
      { nom: '× 5, c’est × 10 puis ÷ 2', ex: '48 × 5 = 480 ÷ 2 = 240' },
      { nom: '× 25, c’est × 100 puis ÷ 4', ex: '36 × 25 = 3 600 ÷ 4 = 900' },
      { nom: '× 11 : on écrit la somme des deux chiffres au milieu', ex: '43 × 11 = 4 | 4+3 | 3 = 473' },
      { nom: 'Dizaines puis unités', ex: '47 × 6 = 240 + 42 = 282' },
      { nom: 'Autour d’un carré : (a − 1)(a + 1) = a² − 1', ex: '49 × 51 = 2 500 − 1 = 2 499' },
    ],
  },
  {
    skill: 'div',
    titre: 'Simplifier avant de diviser',
    regles: [
      { nom: '÷ 5, c’est × 2 puis ÷ 10', ex: '135 ÷ 5 = 270 ÷ 10 = 27' },
      { nom: 'Diviser les deux nombres par le même facteur', ex: '840 ÷ 24 = 210 ÷ 6 = 35' },
      { nom: '÷ 25, c’est × 4 puis ÷ 100', ex: '300 ÷ 25 = 1 200 ÷ 100 = 12' },
    ],
  },
  {
    skill: 'frac',
    titre: 'Connaître les fractions usuelles',
    regles: [
      { nom: '1/4 = 0,25 · 1/8 = 0,125 · 3/8 = 0,375', ex: '0,375 × 16 = 3/8 × 16 = 6' },
      { nom: 'Multiplier par 0,25, c’est diviser par 4', ex: '0,25 × 48 = 12' },
      { nom: 'Multiplier par 0,75, c’est ôter un quart', ex: '0,75 × 64 = 64 − 16 = 48' },
    ],
  },
  {
    skill: 'pct',
    titre: 'Partir de 10 %',
    regles: [
      { nom: '10 % = ÷ 10 ; 5 % = la moitié de 10 %', ex: '15 % de 240 = 24 + 12 = 36' },
      { nom: 'x % de y = y % de x', ex: '8 % de 25 = 25 % de 8 = 2' },
      { nom: 'Hausse de 20 % = × 1,2 ; baisse de 15 % = × 0,85', ex: '150 × 1,2 = 180' },
    ],
  },
  {
    skill: 'conv',
    titre: 'Conversions aéronautiques',
    regles: [
      { nom: '1 NM = 1,852 km : doubler puis retirer 15 % de la valeur de départ', ex: '100 NM ≈ 200 − 15 = 185 km (exact : 185,2)' },
      { nom: '1 ft = 0,3048 m : multiplier par 0,3 pour un ordre de grandeur', ex: '10 000 ft ≈ 3 000 m (exact : 3 048 m)' },
      { nom: 'Le nœud vaut 1 NM par heure, donc 1,852 km/h', ex: '200 kt ≈ 370 km/h (exact : 370,4)' },
      { nom: 'm/s vers km/h : × 3,6', ex: '100 m/s = 360 km/h' },
    ],
  },
  {
    skill: 'vdt',
    titre: 'Vitesse, distance, temps',
    regles: [
      { nom: 'Vitesse en NM par minute : diviser les nœuds par 60', ex: '360 kt = 6 NM/min' },
      { nom: 'Temps = distance ÷ vitesse par minute', ex: '50 NM à 120 kt : 50 ÷ 2 = 25 min' },
      { nom: 'Distance = vitesse × temps, en heures', ex: '450 kt pendant 20 min : 450 ÷ 3 = 150 NM' },
    ],
  },
  {
    skill: 'r3',
    titre: 'Règle de trois',
    regles: [
      { nom: 'Passer par l’unité', ex: '240 L en 3 h, donc 80 L par heure, donc 400 L en 5 h' },
      { nom: 'Vérifier le sens : plus vite, moins de temps', ex: '2 h à 300 kt, donc 1 h 30 à 400 kt' },
    ],
  },
  {
    skill: 'multi',
    titre: 'Problèmes à étapes',
    regles: [
      { nom: 'Poser les données avec leurs unités, puis enchaîner', ex: '450 NM à 300 kt = 1,5 h ; à 1 200 kg/h : 1 800 kg' },
      { nom: 'Contrôler l’ordre de grandeur avant de choisir', ex: 'Un résultat de 18 000 kg pour 1,5 h de vol se repère tout de suite' },
    ],
  },
];

type Run = { kind: 'calcul' | 'problemes'; skills: MathSkill[]; budget: number } | null;

export function Calcul() {
  const { mode, etats } = useCarnet();
  // Lien profond ?train= (tableau de préparation) : un générateur de calcul ou une banque de contenu.
  const [train] = useState(() => consumeParam('train'));
  const [run, setRun] = useState<Run>(() =>
    train && train in SKILLS
      ? { kind: MENTAL.includes(train as MathSkill) ? 'calcul' : 'problemes', skills: [train as MathSkill], budget: MENTAL.includes(train as MathSkill) ? 20 : 6 }
      : null,
  );
  const [sprintSkill, setSprintSkill] = useState<string | null>(null);
  const [sprintSec, setSprintSec] = useState(90);
  const [probSkill, setProbSkill] = useState<string | null>(null);
  const [probN, setProbN] = useState(4);

  const [tete, setTete] = useState(train === TETE_SKILL);
  const [banque, setBanque] = useState<string[] | null>(() => (train && train !== TETE_SKILL && REGISTRE.competences.has(train) ? [train] : null));
  const [lecon, setLecon] = useState<string | null>(() => {
    const l = consumeParam('lecon');
    return l && REGISTRE.lecons.has(l) ? l : null;
  });

  if (tete) return <CalculTeteRun route="calcul" onExit={() => setTete(false)} />;
  if (run) return <FreeRun kind={run.kind} skills={run.skills} budget={run.budget} route="calcul" onExit={() => setRun(null)} />;
  if (banque) return <BanqueRun competences={banque} route="calcul" onExit={() => setBanque(null)} />;
  if (lecon) return <LeconRun id={lecon} route="calcul" onExit={() => setLecon(null)} />;

  const quiz = mode === 'entrainer';
  return (
    <Shell
      route="calcul"
      hint={
        quiz
          ? 'Sans calculatrice. Le sprint enchaîne les calculs au clavier ; les problèmes autorisent le brouillon.'
          : 'Les méthodes qui font gagner des secondes. Chaque fiche propose un exemple à résoudre, sans note.'
      }
    >
      <div className="page">
        {quiz ? (
          <>
            <div className="launch-grid">
              <section className="launch panel rise d1">
                <span className="mono accent launch-eopn">EOPN-001 · TAMI-C, ARITHMÉTIQUE</span>
                <h2 className="serif launch-h">Sprint de calcul</h2>
                <p className="launch-p">Des calculs enchaînés contre la montre. Le niveau monte quand tu réussis vite, il redescend à la première erreur.</p>
                <SkillChips options={MENTAL.map((s) => ({ id: s, name: SKILLS[s].name }))} value={sprintSkill} onChange={setSprintSkill} />
                <div className="launch-row">
                  <Seg values={[60, 90, 120]} value={sprintSec} onChange={setSprintSec} unit="s" />
                  <button type="button" className="btn" onClick={() => setRun({ kind: 'calcul', skills: sprintSkill ? [sprintSkill as MathSkill] : MENTAL, budget: sprintSec })}>
                    Lancer
                    <Icon d={ICON_PATHS.fleche} size={20} width={2} />
                  </button>
                </div>
              </section>
              <section className="launch panel rise d2">
                <span className="mono accent launch-eopn">EOPN-012 · CSSA, PROBLÈMES ARITHMÉTIQUES</span>
                <h2 className="serif launch-h">Problèmes de vol</h2>
                <p className="launch-p">Vitesse, carburant, conversions : des énoncés courts à quatre propositions, avec la méthode au corrigé.</p>
                <SkillChips options={PROBLEMS.map((s) => ({ id: s, name: SKILLS[s].name }))} value={probSkill} onChange={setProbSkill} />
                <div className="launch-row">
                  <Seg values={[4, 8, 12]} value={probN} onChange={setProbN} unit="énoncés" />
                  <button type="button" className="btn" onClick={() => setRun({ kind: 'problemes', skills: probSkill ? [probSkill as MathSkill] : PROBLEMS, budget: probN })}>
                    Lancer
                    <Icon d={ICON_PATHS.fleche} size={20} width={2} />
                  </button>
                </div>
              </section>
              <section className="launch panel rise d3">
                <span className="mono accent launch-eopn">EOPN-012 · CALCUL DE TÊTE DU PILOTE</span>
                <h2 className="serif launch-h">Règles de tête en vol</h2>
                <p className="launch-p">
                  Règle du 60, plan à 3°, température standard, vent de travers, vitesse vraie, calage, virage : la règle de tête et la valeur exacte sont
                  acceptées. Saisie au pavé, chrono cible, schéma tracé à la correction.
                </p>
                <div className="launch-row">
                  <button type="button" className="btn ghost" onClick={() => setLecon(TETE_LECON)}>
                    Revoir les règles
                  </button>
                  <button type="button" className="btn" onClick={() => setTete(true)}>
                    Lancer 8 énoncés
                    <Icon d={ICON_PATHS.fleche} size={20} width={2} />
                  </button>
                </div>
              </section>
              <BanqueDomaine
                className="rise d4"
                domaines={['maths']}
                eyebrow="EOPN-001 · EOPN-012 · CALCUL DU PILOTE"
                titre="Unités et calcul aéro"
                texte="Conversions NM, kt, ft, pente, taux de descente : les calculs de tête qu’on fait en vol, corrigés avec la méthode."
                onRun={setBanque}
              />
            </div>

            <details className="prep-comp rise d3">
              <summary>
                <span className="cap">Détail par compétence</span>
                <span className="mono faint">Échelon de 1 à 5, réglé pour viser environ 80 % de réussite</span>
              </summary>
              <div className="table-wrap">
              <SkillTable etat={etats.maths} options={[...MENTAL, ...PROBLEMS].map((s) => ({ id: s, name: SKILLS[s].name }))} eopn={(id) => SKILLS[id as MathSkill].eopn.join(' · ')} />
            </div>
            </details>
            <p className="note">
              Le référentiel officiel ne publie ni programme ni niveau : il parle seulement d’« arithmétique » (TAMI-C) et de « problèmes arithmétiques » (CSSA).
              Ce périmètre est donc une proposition, à ajuster dès qu’une source plus précise apparaît.
            </p>
          </>
        ) : (
          <>
            <SectionHead title="Méthodes de calcul" caption="Neuf fiches, de l’addition au problème à étapes" right="EOPN-001 · EOPN-012" />
            <div className="methods">
              {METHODES.map((m, i) => (
                <MethodCard key={m.skill} m={m} delay={Math.min(5, i + 1)} />
              ))}
            </div>
            <LeconsDomaine domaines={['maths']} titre="Leçons de calcul" caption="Pas à pas, avec questions" onLecon={setLecon} />
          </>
        )}
      </div>
    </Shell>
  );
}

function Seg({ values, value, onChange, unit }: { values: number[]; value: number; onChange: (v: number) => void; unit: string }) {
  return (
    <div className="duree seg" role="radiogroup" aria-label={unit}>
      {values.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={`duree-b${v === value ? ' on' : ''}`} onClick={() => onChange(v)}>
          {v}
          <span>{unit.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}

function MethodCard({ m, delay }: { m: Methode; delay: number }) {
  const [ex, setEx] = useState<MathItem | null>(null);
  const [shown, setShown] = useState(false);
  const info = SKILLS[m.skill];
  const tryOne = () => {
    setEx(makeMathItem(m.skill, 2, newSeed()));
    setShown(false);
  };
  return (
    <article className={`method panel rise d${delay}`}>
      <span className="mono faint method-fam">
        {info.family.toUpperCase()} · {info.name.toUpperCase()}
      </span>
      <h3 className="serif method-h">{m.titre}</h3>
      <ul className="method-rules">
        {m.regles.map((r) => (
          <li key={r.nom}>
            <span className="method-rule">{r.nom}</span>
            <span className="mono method-ex">{r.ex}</span>
          </li>
        ))}
      </ul>
      <div className="method-try">
        {ex ? (
          <>
            <p className="method-q">{ex.prompt}</p>
            {shown ? (
              <div className="pop">
                <p className="mono method-a">{ex.answerText}</p>
                <p className="method-why">{ex.why}</p>
              </div>
            ) : null}
            <div className="method-actions">
              {!shown && (
                <button type="button" className="btn small" onClick={() => setShown(true)}>
                  Voir la solution
                </button>
              )}
              <button type="button" className="btn small ghost" onClick={tryOne}>
                Un autre
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn small ghost" onClick={tryOne}>
            Essayer un exemple
          </button>
        )}
      </div>
    </article>
  );
}
