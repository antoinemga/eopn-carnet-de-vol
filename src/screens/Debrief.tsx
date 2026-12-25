import { useEffect, useMemo, useState } from 'react';
import { Choices } from '../components/Choices';
import { NumberEntry } from '../components/NumberEntry';
import { useCarnet } from '../engine/carnet';
import { allSeances } from '../engine/db';
import { exerciceDe, legendeErreurs, trierErreurs } from '../engine/debrief';
import { lancerExercice } from '../engine/exercices';
import { median } from '../engine/state';
import type { Seance, Tentative } from '../engine/types';
import { SKILLS, isCorrect, makeMathItem, type MathSkill } from '../gen/maths';
import { INST_SKILLS, makeInstItem, type InstSkill } from '../gen/instruments';
import { Panel } from '../instruments/Panel';
import { FlashPanel } from '../instruments/FlashPanel';
import { CarteQuestion } from '../components/CarteQuestion';
import { MapView } from '../components/MapView';
import { CARTE_SKILLS, makeCarteItem, type CarteItem, type CarteSkill } from '../gen/carte';
import { ItemView } from '../components/ItemView';
import { plain } from '../components/RichText';
import { makeDesig, makeQsj } from '../gen/escadrons';
import { nomAppareil } from '../components/Unites';
import { REGISTRE } from '../content/registry';
import { bonneReponse } from '../engine/banque';
import { SUITE_SKILLS, lettre, makeSuiteItem, type SuiteSkill } from '../gen/suites';
import { SuiteQuestion } from './Suites';
import { ROTATION_SKILL, ROTATION_SKILLS, makeRotItem } from '../gen/rotation';
import { RotationQuestion } from './Rotation';
import { MATRICES_SKILL, MATRICES_SKILLS, makeMatItem } from '../gen/matrices';
import { MatricesQuestion } from './Matrices';
import { PATRONS_SKILL, PATRONS_SKILLS, makePatItem } from '../gen/patrons';
import { ATTITUDE_SKILL, ATTITUDE_SKILLS, makeAttItem, sens, nez } from '../gen/attitude';
import { AttitudeQuestion } from './Attitude';
import { PatronsQuestion } from './Patrons';
import { makeSoItem } from '../gen/salleops';
import { SalleOpsQuestion } from './SalleOps';
import { go } from '../lib/router';
import { fr as frTete, makeTete, NOMS_FAMILLES, TETE } from '../gen/calcultete';
import { CAUSES, makePanne, NOMS_PANNES, NOMS_SCENARIOS, PANNES, type PanneId } from '../gen/pannes';
import { makePerime, moisLisible } from '../gen/perime';
import { PARCOURS, PARCOURS_NOM } from '../gen/parcours';
import { lireSigles, makeSigle, SIGLES_NOM } from '../gen/sigles';
import { localDay } from '../lib/day';
import { Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './debrief.css';

interface Bloc {
  id: string;
  name: string;
  eopn: string;
  ts: Tentative[];
}

interface Regen {
  prompt: string;
  answer: string;
  why: string;
  skillName: string;
  carte: CarteItem | null;
  /** Exercice entier (sprint, frise…) : `answer` est un bilan, affiché seul, pas une bonne réponse. */
  bilan?: boolean;
}

const LIB_PERIME: Record<string, string> = { 'a-jour': 'encore à jour', perime: 'périmée', jamais: 'jamais vraie' };

/** Recrée l'item d'une tentative à partir de sa graine : le journal ne stocke pas les énoncés. */
function regen(t: Tentative): Regen {
  if (t.module === 'maths') {
    const it = makeMathItem(t.skill as MathSkill, t.echelon, t.seed);
    return { prompt: it.prompt, answer: it.answerText, why: it.why, skillName: SKILLS[t.skill as MathSkill]?.name ?? t.skill, carte: null };
  }
  if (t.sprint) {
    return {
      prompt: `Sprint · échelon ${t.echelon}`,
      answer: ['palonnier', 'multitache', 'poursuite', 'pilotage-hud'].includes(t.skill) ? t.reponse : `${t.sprint.justes}/${t.sprint.tentes} justes · ${Math.round(t.sprint.debit)} par min`,
      why: 'Bilan sous le seuil de réussite. Un sprint ne part pas en révision : il se refait en entier.',
      skillName: exerciceDe(t)?.nom ?? t.skill,
      carte: null,
      bilan: true,
    };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('rotation:')) {
    const it = makeRotItem(t.echelon, t.seed);
    return { prompt: it.propose ? 'Même figure ou figure retournée ?' : `Rotation mentale · ${it.echelon >= 4 ? 'cubes en 3D' : 'forme plane'}`, answer: it.choix.find((c) => c.juste)?.libelle ?? 'la figure tournée', why: it.explication, skillName: ROTATION_SKILLS[ROTATION_SKILL].name, carte: null };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('salleops:')) {
    const it = makeSoItem(t.echelon, t.seed);
    return { prompt: `Salle d’opérations · ${it.tache === 'prioritaire' ? 'contact prioritaire' : `classement de ${it.contacts.length} contacts`}`, answer: it.maj ? `${it.attendu.join('')} puis ${it.maj.attendu.join('')}` : it.tache === 'prioritaire' ? it.attendu[0] : it.attendu.join(', '), why: it.explication, skillName: REGISTRE.competences.get(it.skill)?.nom ?? 'Structuration', carte: null };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('patrons:')) {
    const it = makePatItem(t.echelon, t.seed);
    const j = it.choix.findIndex((c) => c.juste);
    return { prompt: `Patrons de cube · ${it.question}`, answer: it.choix[j].libelle ?? `choix ${j + 1}`, why: it.explication, skillName: PATRONS_SKILLS[PATRONS_SKILL].name, carte: null };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('attitude:')) {
    const it = makeAttItem(t.echelon, t.seed);
    const v = it.st;
    const etat = [`${sens(v.bank)} ${Math.abs(v.bank)}°`, it.echelon >= 2 ? `${nez(v.pitch)} ${Math.abs(v.pitch)}°` : '', it.echelon >= 3 ? `cap ${String(v.hdg).padStart(3, '0')}°` : ''].filter(Boolean).join(', ');
    return { prompt: `Attitude inverse · échelon ${it.echelon}`, answer: `tableau ${'ABCD'[it.choix.findIndex((c) => c.juste)]} (${etat})`, why: it.explication, skillName: ATTITUDE_SKILLS[ATTITUDE_SKILL].name, carte: null };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('matrices:')) {
    const it = makeMatItem(t.echelon, t.seed);
    const rep = it.choix.findIndex((c) => c.juste) + 1;
    return { prompt: `Matrices · échelon ${it.echelon}${it.echelon === 5 ? ' · superposition' : ''}`, answer: `choix ${rep}`, why: it.explication, skillName: MATRICES_SKILLS[MATRICES_SKILL].name, carte: null };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('tete:')) {
    const it = makeTete(t.echelon, t.seed);
    return {
      prompt: it.enonce,
      answer: `${frTete(it.exact, it.dec)} ${it.unite}${it.sens ? ` · ${it.sens.choix[it.sens.bon].replace('Je suis ', '').toLowerCase()}` : ''}`,
      why: `${it.etapes.join(' ')} Exact : ${it.exactCalcul}.`,
      skillName: `${TETE.nom} · ${NOMS_FAMILLES[it.famille]}`,
      carte: null,
    };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('inst-pannes:')) {
    const it = makePanne(t.echelon, t.seed);
    return { prompt: `Diagnostic de panne · ${NOMS_SCENARIOS[it.scenario]}`, answer: NOMS_PANNES[it.panne], why: CAUSES[it.panne], skillName: PANNES.nom, carte: null };
  }
  if (t.module === 'banque' && /^esc-[a-z-]+:/.test(t.itemKey)) {
    const skillName = REGISTRE.competences.get(t.skill)?.nom ?? t.skill;
    const unites = [...REGISTRE.unites.values()];
    if (t.itemKey.startsWith('esc-qui-suis-je:')) {
      const it = makeQsj(unites, t.echelon, t.seed, nomAppareil);
      return { prompt: `Qui suis-je ? ${it.indices[0]?.texte ?? ''}`, answer: it.u.designation, why: it.indices.map((i) => i.texte).join(' '), skillName, carte: null };
    }
    if (t.itemKey.startsWith('esc-designation:')) {
      const it = makeDesig(unites, t.echelon, t.seed);
      return { prompt: it.enonce, answer: it.choix?.find((c) => c.juste)?.texte ?? it.admin ?? it.u.designation, why: it.explication, skillName, carte: null };
    }
    if (t.itemKey.startsWith('esc-perime:')) {
      const it = makePerime(t.echelon, t.seed);
      return { prompt: `Fiche ${/^[aeiouyéh]/i.test(moisLisible(it.fiche)) ? 'd’' : 'de '}${moisLisible(it.fiche)} : « ${it.affirmation} »`, answer: LIB_PERIME[it.attendu], why: `Avant : ${it.c.avant} Depuis : ${it.c.apres}`, skillName, carte: null };
    }
    if (t.itemKey.startsWith('esc-sigles:')) {
      const tous = lireSigles([...REGISTRE.termes.values()], unites);
      const tire = makeSigle(tous, t.echelon, t.seed);
      // Le glossaire a pu s'enrichir depuis : la clé dit quel sigle était posé.
      const it = tire.key === t.itemKey ? tire : makeSigle(tous, t.echelon, t.seed, t.itemKey.split(':')[1]);
      return { prompt: `Décoder le sigle ${it.s.sigle}`, answer: it.sens.developpe, why: it.s.definition, skillName: SIGLES_NOM, carte: null };
    }
    if (t.itemKey.startsWith('esc-parcours:')) {
      const p = PARCOURS.find((x) => x.id === t.itemKey.split(':')[1]);
      const fautes = t.ecart ?? 0;
      return { prompt: p?.titre ?? PARCOURS_NOM, answer: `${fautes} erreur${fautes > 1 ? 's' : ''} de tracé`, why: p ? `À réciter : ${p.recit}` : '', skillName: PARCOURS_NOM, carte: null, bilan: true };
    }
    return { prompt: t.itemKey.startsWith('esc-frise:') ? 'Replacer six événements sur la frise' : 'Reconstituer l’ordre de bataille', answer: `Bien placés : ${t.reponse}`, why: 'Le détail de la correction était affiché à la fin de l’exercice.', skillName, carte: null, bilan: true };
  }
  if (t.module === 'banque' && t.itemKey.startsWith('suites:')) {
    const it = makeSuiteItem(t.skill as SuiteSkill, t.echelon, t.seed);
    const vis = it.termes.map((v) => (v === null ? '?' : it.lettres ? lettre(v) : v.toLocaleString('fr-FR'))).join('  ');
    return { prompt: vis, answer: `${it.reponseTexte} · ${it.regle}`, why: it.why, skillName: SUITE_SKILLS[it.skill].name, carte: null };
  }
  if (t.module === 'banque') {
    const it = REGISTRE.items.get(t.itemKey);
    const skillName = REGISTRE.competences.get(t.skill)?.nom ?? t.skill;
    if (!it) return { prompt: 'Item retiré du contenu', answer: '—', why: '', skillName, carte: null };
    return { prompt: plain(it.enonce), answer: plain(bonneReponse(it)), why: plain(it.explication), skillName, carte: null };
  }
  if (t.module === 'carte') {
    const it = makeCarteItem(t.skill as CarteSkill, t.echelon, t.seed);
    const prompt = it.skill === 'ident' && it.target ? 'Quelle base était signalée sur la carte ?' : it.prompt;
    return { prompt, answer: it.answerText, why: it.why, skillName: CARTE_SKILLS[t.skill as CarteSkill]?.name ?? t.skill, carte: it };
  }
  const it = makeInstItem(t.skill as InstSkill, t.echelon, t.seed);
  return { prompt: it.prompt, answer: it.answerText, why: it.why, skillName: INST_SKILLS[t.skill as InstSkill]?.name ?? t.skill, carte: null };
}

/** Quelques générateurs journalisent des ids (unités essayées, panne choisie) : on affiche leur nom. */
function reponseLisible(t: Tentative): string {
  if (t.itemKey.startsWith('esc-perime:')) return LIB_PERIME[t.reponse] ?? t.reponse;
  if (t.itemKey.startsWith('inst-pannes:')) return NOMS_PANNES[t.reponse as PanneId] ?? t.reponse;
  if (t.itemKey.startsWith('esc-qui-suis-je:'))
    return t.reponse
      .split(',')
      .map((id) => REGISTRE.unites.get(id)?.designation ?? id)
      .join(', puis ');
  return t.reponse || '—';
}

const s1 = (ms: number) => (ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

export function Debrief() {
  const { derniere } = useCarnet();
  const [seance, setSeance] = useState<Seance | null>(derniere);
  const [revanche, setRevanche] = useState(false);

  useEffect(() => {
    if (derniere) {
      setSeance(derniere);
      return;
    }
    allSeances().then((all) => {
      const closed = all.filter((s) => s.fin !== null && s.contexte !== 'revanche').sort((a, b) => b.debut - a.debut);
      setSeance(closed[0] ?? null);
    });
  }, [derniere]);

  const blocs: Bloc[] = useMemo(() => {
    if (!seance) return [];
    const mental = seance.tentatives.filter((t) => t.module === 'maths' && t.format === 'saisie');
    const cadrans = seance.tentatives.filter((t) => t.module === 'instruments');
    const probs = seance.tentatives.filter((t) => t.module === 'maths' && t.format === 'qcm');
    const carte = seance.tentatives.filter((t) => t.module === 'carte');
    const banque = seance.tentatives.filter((t) => t.module === 'banque');
    return [
      { id: 'calcul', name: 'Sprint de calcul', eopn: 'EOPN-001', ts: mental },
      { id: 'cadrans', name: 'Lecture rapide', eopn: 'EOPN-010 · 011', ts: cadrans },
      { id: 'carte', name: 'Navigation', eopn: 'EOPN-012', ts: carte },
      { id: 'problemes', name: 'Problèmes de vol', eopn: 'EOPN-012', ts: probs },
      { id: 'banque', name: banque.every((t) => /^[a-z]+:/.test(t.itemKey) && !REGISTRE.items.has(t.itemKey)) ? 'Aptitudes' : 'Leçons, banques et aptitudes', eopn: [...new Set(banque.flatMap((t) => t.eopn))].map((e) => e.slice(5)).join(' · ') || 'EOPN', ts: banque },
    ].filter((b) => b.ts.length);
  }, [seance]);

  if (!seance) {
    return (
      <Shell route="accueil">
        <div className="debrief">
          <SectionHead title="Aucun vol à débriefer" caption="Ta première mission t'attend" />
          <button type="button" className="btn" style={{ marginTop: 24 }} onClick={() => go('accueil')}>
            Briefing
          </button>
        </div>
      </Shell>
    );
  }

  const all = seance.tentatives;
  const ok = all.filter((t) => t.resultat === 'juste').length;
  const tri = trierErreurs(all);
  const { montrer, rejouables, reprogrammees, ailleurs } = tri;
  const duJour = seance.jour === localDay();
  // Un sprint réussi contient souvent des fautes : ne pas annoncer « aucune erreur ».
  const sprintImparfait = all.some((t) => t.sprint && t.sprint.justes < t.sprint.tentes);
  const minutes = Math.max(1, Math.round(((seance.fin ?? Date.now()) - seance.debut) / 60000));

  if (revanche) return <Revanche errors={rejouables} demain={duJour} onEnd={() => setRevanche(false)} />;

  return (
    <Shell route="accueil">
      <div className="debrief">
        <div className="debrief-top">
          <div>
            <span className="mono accent kick">DÉBRIEFING · {seance.jour.split('-').reverse().join('.')}</span>
            <h1 className="serif debrief-h rise">{ok / Math.max(1, all.length) >= 0.8 ? 'Belle mission.' : 'Mission accomplie.'}</h1>
          </div>
          <div className="debrief-big">
            <Stat value={`${ok}/${all.length}`} label="Réponses justes" />
            <Stat value={`${Math.round((ok / Math.max(1, all.length)) * 100)} %`} label="Réussite" />
            <Stat value={`${minutes} min`} label="En vol" />
          </div>
        </div>

        <svg className="debrief-route" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
          <path className="draw" style={{ ['--len' as string]: 1100 }} d="M10 30 C 300 30 400 8 600 10 S 900 20 990 12" stroke="var(--accent)" strokeWidth="1.4" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>

        <div className="blocs">
          {blocs.map((b, i) => {
            const bok = b.ts.filter((t) => t.resultat === 'juste');
            const med = median(bok.map((t) => t.tempsMs));
            const ech = b.ts.reduce((a, t) => a + t.echelon, 0) / b.ts.length;
            return (
              <div key={b.id} className={`bloc panel rise d${i + 1}`}>
                <span className="mono muted bloc-eopn">{b.eopn}</span>
                <span className="serif bloc-name">{b.name}</span>
                <div className="bloc-stats">
                  <span>
                    <b className="mono">
                      {bok.length}/{b.ts.length}
                    </b>
                    <i>justes</i>
                  </span>
                  <span>
                    <b className="mono">{med ? `${s1(med)} s` : '—'}</b>
                    <i>médiane</i>
                  </span>
                  <span>
                    <b className="mono">{ech.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</b>
                    <i>échelon</i>
                  </span>
                </div>
                <div className="bloc-dots" aria-hidden="true">
                  {b.ts.map((t) => (
                    <span key={t.id} className={t.resultat === 'juste' ? 'ok' : 'bad'} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <SectionHead
          title={montrer.length ? 'À retenir' : sprintImparfait ? 'Rien à reprendre' : 'Aucune erreur'}
          caption={legendeErreurs(tri, duJour ? 'demain' : 'le lendemain')}
          right={reprogrammees ? 'RÉVISION EN JOURS RÉELS' : undefined}
        />
        <ul className="errors">
          {montrer.map((t) => {
            const r = regen(t);
            return (
              <li key={t.id} className={`error${r.carte ? ' has-map' : ''}`}>
                <div className="error-body">
                  <span className="mono faint error-skill">{r.skillName.toUpperCase()}</span>
                  <span className="error-q">{r.prompt}</span>
                  <span className="error-a">
                    {r.bilan ? (
                      <span className="mono">{r.answer}</span>
                    ) : (
                      <>
                        <span className="bad-txt mono">{reponseLisible(t)}</span>
                        <Icon d={ICON_PATHS.fleche} size={14} />
                        <span className="ok-txt mono">{r.answer}</span>
                      </>
                    )}
                  </span>
                  <span className="error-why">{r.why}</span>
                </div>
                {r.carte && (
                  <div className="error-map">
                    <MapView dots={false} highlight={r.carte.show.route ? undefined : r.carte.target?.id} route={r.carte.show.route} scale={false} compass={false} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {montrer.length > rejouables.length && (
          <div className="debrief-ailleurs">
            <p>
              {rejouables.length
                ? `La revanche reprend ${rejouables.length} erreur${rejouables.length > 1 ? 's' : ''} sur ${montrer.length}. Le reste se refait dans son exercice :`
                : 'Pas de revanche immédiate ici : ces erreurs se reprennent dans leur exercice.'}
            </p>
            {ailleurs.map((x) => (
              <button key={x.train} type="button" className={`btn small${rejouables.length ? ' ghost' : ''}`} onClick={() => lancerExercice(x)}>
                {x.nom}
              </button>
            ))}
          </div>
        )}

        <div className="debrief-actions">
          {rejouables.length > 0 && (
            <button type="button" className="btn" onClick={() => setRevanche(true)}>
              Revanche immédiate
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          )}
          <button type="button" className="btn ghost" onClick={() => go('accueil')}>
            Retour au carnet
          </button>
        </div>
      </div>
    </Shell>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stat">
      <span className="serif stat-v">{value}</span>
      <span className="cap muted stat-l">{label}</span>
    </div>
  );
}

/** Rejoue tout de suite les erreurs du vol : l'échéance du lendemain reste inchangée. */
function Revanche({ errors, demain, onEnd }: { errors: Tentative[]; demain: boolean; onEnd: () => void }) {
  const { startSeance, record, closeSeance } = useCarnet();
  const [i, setI] = useState(0);
  const [value, setValue] = useState('');
  const [eteint, setEteint] = useState(-1); // cadran fantôme : index de la question dont le tableau s'est éteint
  const [chosen, setChosen] = useState<string | null>(null);
  const [res, setRes] = useState<'' | 'ok' | 'bad'>('');
  const [t0, setT0] = useState(Date.now());

  useEffect(() => {
    startSeance('revanche');
    return () => {
      void closeSeance();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const t = errors[i];
  if (!t) {
    return (
      <Shell route="accueil">
        <div className="debrief">
          <SectionHead title="Revanche terminée" caption={demain ? "Les erreurs restent prévues pour demain : c'est la révision espacée qui ancre." : 'Tes réponses sont au carnet.'} />
          <button type="button" className="btn" style={{ marginTop: 24 }} onClick={onEnd}>
            Retour au débriefing
          </button>
        </div>
      </Shell>
    );
  }
  const math = t.module === 'maths' ? makeMathItem(t.skill as MathSkill, t.echelon, t.seed) : null;
  const inst = t.module === 'instruments' ? makeInstItem(t.skill as InstSkill, t.echelon, t.seed) : null;
  const answer = math?.answerText ?? inst?.answerText ?? '';

  const submit = (given: string) => {
    const ok = math ? isCorrect(math, given) : given === answer;
    record({ ...t, reponse: given, resultat: ok ? 'juste' : 'faux', tempsMs: Date.now() - t0, revision: true });
    setRes(ok ? 'ok' : 'bad');
    setChosen(given);
  };
  const next = () => {
    setI(i + 1);
    setValue('');
    setChosen(null);
    setRes('');
    setT0(Date.now());
  };

  if (t.module === 'banque' && t.itemKey.startsWith('rotation:')) {
    const it = makeRotItem(t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <RotationQuestion
            key={t.id}
            it={it}
            head="ROTATION MENTALE"
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque' && t.itemKey.startsWith('matrices:')) {
    const it = makeMatItem(t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <MatricesQuestion
            key={t.id}
            it={it}
            head={`MATRICES · ÉCHELON ${it.echelon}`}
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque' && t.itemKey.startsWith('attitude:')) {
    const it = makeAttItem(t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <AttitudeQuestion
            key={t.id}
            it={it}
            head={`ATTITUDE INVERSE · ÉCHELON ${it.echelon}`}
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque' && t.itemKey.startsWith('patrons:')) {
    const it = makePatItem(t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <PatronsQuestion
            key={t.id}
            it={it}
            head={`PATRONS DE CUBE · ÉCHELON ${it.echelon}`}
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque' && t.itemKey.startsWith('salleops:')) {
    const it = makeSoItem(t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <SalleOpsQuestion
            key={t.id}
            it={it}
            head={`SALLE D’OPÉRATIONS · ÉCHELON ${it.echelon}`}
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque' && t.itemKey.startsWith('suites:')) {
    const it = makeSuiteItem(t.skill as SuiteSkill, t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <SuiteQuestion
            key={t.id}
            it={it}
            head={SUITE_SKILLS[it.skill].name.toUpperCase()}
            onAnswer={(ok, reponse, ms, piege) => record({ ...t, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: true, ...(piege ? { piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'banque') {
    const it = REGISTRE.items.get(t.itemKey);
    if (!it)
      return (
        <Shell route="accueil" focus>
          <div className="debrief revanche">
            <SectionHead title="Item retiré du contenu" caption="Il ne peut plus être rejoué." />
            <button type="button" className="btn" onClick={next}>
              Suivant
            </button>
          </div>
        </Shell>
      );
    return (
      <Shell route="accueil" focus>
        <div className="debrief revanche">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <ItemView
            key={t.id}
            item={it}
            seed={t.seed}
            head={(REGISTRE.competences.get(it.competence)?.nom ?? it.competence).toUpperCase()}
            onAnswer={(a) => record({ ...t, reponse: a.reponse, resultat: a.ok ? 'juste' : 'faux', tempsMs: a.ms, revision: true, ...(a.piege ? { piege: a.piege } : {}) })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  if (t.module === 'carte') {
    const it = makeCarteItem(t.skill as CarteSkill, t.echelon, t.seed);
    return (
      <Shell route="accueil" focus>
        <div className="debrief">
          <div className="run-head revanche-head">
            <span className="mono muted">
              REVANCHE · {i + 1}/{errors.length}
            </span>
            <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
              <Icon d={ICON_PATHS.fermer} size={14} />
              <span>Arrêter</span>
            </button>
          </div>
          <CarteQuestion
            key={t.id}
            it={it}
            head={CARTE_SKILLS[it.skill].name.toUpperCase()}
            onAnswer={(a) => record({ ...t, reponse: a.reponse, resultat: a.ok ? 'juste' : 'faux', tempsMs: a.ms, revision: true })}
            onNext={next}
            nextLabel={i + 1 >= errors.length ? 'Terminer la revanche' : 'Suivant'}
          />
        </div>
      </Shell>
    );
  }
  return (
    <Shell route="accueil" focus>
      <div className="debrief revanche">
        <div className="run-head">
          <span className="mono muted">
            REVANCHE · {i + 1}/{errors.length}
          </span>
          <button type="button" className="route-abort" aria-label="Arrêter" onClick={onEnd}>
            <Icon d={ICON_PATHS.fermer} size={14} />
            <span>Arrêter</span>
          </button>
        </div>
        {inst && inst.flashS !== undefined && chosen === null ? (
          <FlashPanel key={`${i}`} st={inst.st} flashS={inst.flashS} onEteint={() => (setEteint(i), setT0(Date.now()))} />
        ) : (
          inst && <Panel st={inst.st} focus={inst.focus} soloOnPhone={inst.flashS === undefined} animate={inst.flashS === undefined} />
        )}
        {inst?.flashS !== undefined && eteint !== i ? (
          <h2 className="serif revanche-q muted">Lis tout le tableau : la question arrive quand il s’éteint.</h2>
        ) : (
        <>
        <h2 className="serif revanche-q">{math ? math.prompt : inst?.prompt}</h2>
        {math && !math.choices ? (
          <NumberEntry value={value} onChange={setValue} onSubmit={() => submit(value)} disabled={chosen !== null} state={res} />
        ) : (
          <Choices choices={math?.choices ?? inst?.choices ?? []} answer={answer} chosen={chosen} onPick={submit} mono={!inst || !['att', 'turn'].includes(inst.sous ?? inst.skill)} />
        )}
        </>
        )}
        {chosen !== null && (
          <div className="feedback pop">
            <span className={`feedback-title ${res}`}>{res === 'ok' ? 'Juste, revanche prise.' : `Toujours pas : ${answer}`}</span>
            <p className="feedback-text">{math?.why ?? inst?.why}</p>
            <button type="button" className="btn small" onClick={next} autoFocus>
              Suivant
            </button>
          </div>
        )}
      </div>
    </Shell>
  );
}
