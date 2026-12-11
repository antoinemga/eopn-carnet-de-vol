import { useEffect, useState } from 'react';
import { signal } from '../../stark/feedback';
import { useParallax } from '../../stark/motion';
import { Altimeter, COUCHES } from '../components/Altimeter';
import type { Vue } from '../App';

export function Ouverture({ aller, ouvrirCmd }: { aller: (v: Vue) => void; ouvrirCmd: () => void }) {
  const par = useParallax<HTMLDivElement>();
  const [eclate, setEclate] = useState(false);
  const [alt, setAlt] = useState(0);
  // Séquence d'ouverture : l'instrument monte à 6 300 ft, puis se démonte. Une fois, 1,6 s.
  useEffect(() => {
    const a = setTimeout(() => setAlt(6300), 250);
    const b = setTimeout(() => setEclate(true), 1300);
    return () => (clearTimeout(a), clearTimeout(b));
  }, []);
  return (
    <div className="ouv">
      <section className="ouv-hero">
        <div className="ouv-text">
          <span className="cap accent rise">DA V4 « plan d’ingénieur » · révision Stark</span>
          <h1 className="serif ouv-h rise d1">Le plan s’anime quand tu le touches.</h1>
          <p className="ouv-lead rise d2">
            La V4 reste la base. Stark y ajoute une seule matière, la lumière projetée, et cinq gestes : tracer, projeter, verrouiller, balayer, éclater. Chaque effet a un rôle
            pédagogique, et il se tait pendant le chrono.
          </p>
          <div className="ouv-cta rise d3">
            <button type="button" className="btn" onClick={() => aller('decouverte')}>
              Jouer la leçon
            </button>
            <button type="button" className="btn ghost" onClick={() => aller('entrainement')}>
              Les exercices
            </button>
            <button type="button" className="btn ghost small kbd-cta" onClick={ouvrirCmd}>
              Commande <kbd className="mono">⌘K</kbd>
            </button>
          </div>
        </div>
        <div className="ouv-fig" ref={par}>
          <div className="ouv-orbit" aria-hidden="true">
            <svg viewBox="0 0 400 400">
              <circle cx="200" cy="200" r="190" className="orbit tracer" style={{ ['--len' as string]: 1200 }} />
              <circle cx="200" cy="200" r="150" className="orbit thin tracer" style={{ ['--len' as string]: 950 }} />
              {Array.from({ length: 72 }, (_, i) => (
                <line key={i} x1="200" y1="10" x2="200" y2={i % 6 === 0 ? 22 : 16} transform={`rotate(${i * 5} 200 200)`} className="orbit-tick" />
              ))}
            </svg>
          </div>
          <Altimeter alt={alt} exploded={eclate} spin={eclate} size="min(78vw, 420px)" label="Altimètre éclaté en six couches" />
          <ul className="ouv-legend mono" aria-hidden={!eclate}>
            {COUCHES.map((c, i) => (
              <li key={c.id} className={eclate ? 'in' : ''} style={{ transitionDelay: `${0.9 + i * 0.08}s` }}>
                <span className="accent">{i + 1}</span> {c.court}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn ghost small ouv-toggle"
            onClick={() => {
              setEclate((e) => !e);
              signal('projeter');
            }}
          >
            {eclate ? 'Rassembler' : 'Éclater'}
          </button>
        </div>
      </section>

      <section className="ouv-band">
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce qui change</h2>
          <ul className="ticks">
            <li>
              <b>Une couche holo</b> au-dessus du plan : panneaux qui se déplient depuis l’objet touché, réticules qui verrouillent une réponse, lignes de cote.
            </li>
            <li>
              <b>Des objets qu’on démonte</b> : instruments, avions, carte. On apprend en manipulant la cause, pas en lisant une définition.
            </li>
            <li>
              <b>Un débriefing qui pense</b> : ta confiance est demandée avant chaque correction. Une erreur « sûr » passe en tête des révisions.
            </li>
            <li>
              <b>Commande ⌘K</b> : n’importe quelle leçon, exercice ou appareil en trois frappes.
            </li>
          </ul>
        </div>
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce qui ne bouge pas</h2>
          <ul className="ticks quiet">
            <li>Bleu de plan la nuit, calque ivoire le jour, laiton pour tout ce qui se touche.</li>
            <li>Bodoni Moda, Jost en capitales, IBM Plex Mono pour chaque chiffre.</li>
            <li>Une action principale par écran, une navigation identique partout.</li>
            <li>Chaque chiffre affiché porte son statut, sa source et sa date.</li>
          </ul>
        </div>
        <div className="ouv-col">
          <h2 className="serif ouv-h2">Ce qui est interdit</h2>
          <ul className="ticks bad">
            <li>Néon, lueur permanente, pulsation décorative : rejetés en V2.</li>
            <li>Un effet pendant l’effort chronométré, au-delà de 90 ms.</li>
            <li>Un effet qui ne sert ni à comprendre, ni à retenir, ni à se repérer.</li>
            <li>Un son ou une vibration activés par défaut.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
