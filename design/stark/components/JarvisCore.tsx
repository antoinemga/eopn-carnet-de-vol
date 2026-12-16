// Le « cœur » de JARVIS : un petit instrument, pas une mascotte. Ses anneaux disent l'état, rien d'autre.
// Repos = immobile. Seul l'état « analyse » tourne, et il s'arrête dès que la réponse arrive.

export type EtatJarvis = 'veille' | 'ecoute' | 'dictee' | 'analyse' | 'reponse' | 'lecture' | 'erreur' | 'horsligne';

export const LIBELLE_ETAT: Record<EtatJarvis, string> = {
  veille: 'EN VEILLE',
  ecoute: 'À L’ÉCOUTE',
  dictee: 'DICTÉE · JE T’ÉCOUTE',
  analyse: 'RÉFLEXION',
  reponse: 'RÉPONSE',
  lecture: 'LECTURE À VOIX HAUTE',
  erreur: 'INJOIGNABLE',
  horsligne: 'VIA CLAUDE',
};

interface Props {
  etat: EtatJarvis;
  size?: number;
  /** Incrémenté à chaque frappe : l'anneau intérieur s'allume brièvement (accusé de réception). */
  battement?: number;
}

export function JarvisCore({ etat, size = 40, battement = 0 }: Props) {
  const segs = [];
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / 12) * Math.PI * 2 - 0.06;
    const r = 44;
    segs.push(
      <path
        key={i}
        d={`M ${50 + r * Math.sin(a0)} ${50 - r * Math.cos(a0)} A ${r} ${r} 0 0 1 ${50 + r * Math.sin(a1)} ${50 - r * Math.cos(a1)}`}
        className={i % 3 === 0 ? 'jc-seg fort' : 'jc-seg'}
      />,
    );
  }
  return (
    <span className={`jc jc-${etat}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <g className="jc-ext">{segs}</g>
        <circle className="jc-mid" cx="50" cy="50" r="31" />
        <circle key={battement} className="jc-int" cx="50" cy="50" r="19" />
        <circle className="jc-noyau" cx="50" cy="50" r="7" />
      </svg>
    </span>
  );
}
