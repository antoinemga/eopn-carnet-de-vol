// Statuts du schéma eopn-contenu/1 (src/content/schema.ts), plus « calcule »
// pour les valeurs que l'appli calcule elle-même (distances, altitudes ISA…).
export type Statut = 'officiel' | 'constructeur' | 'secondaire' | 'incertain' | 'calcule';

const LABEL: Record<Statut, string> = {
  officiel: 'Officiel',
  constructeur: 'Constructeur',
  secondaire: 'Source secondaire',
  incertain: 'Incertain',
  calcule: 'Calculé',
};

/** Source déjà résolue depuis le registre (Source.titre, editeur, url). */
export interface SourceRef {
  titre: string;
  editeur?: string;
  url?: string | null;
}

interface Props {
  statut: Statut;
  sources?: SourceRef[];
  /** Date de validité ou de consultation, AAAA-MM-JJ (affichée au format français). */
  date?: string;
  /** Pour « calcule » : la méthode, en quelques mots. */
  methode?: string;
}

const frDate = (d: string) => {
  const [y, m, j] = d.split('-');
  return j && m && y ? `${j}/${m}/${y}` : d;
};

/**
 * Le garde-fou rendu visible : tout chiffre affiché comme un fait porte son statut,
 * sa source et sa date. « Incertain » s'affiche en avertissement et ne sert
 * jamais de bonne réponse.
 */
export function SourceTag({ statut, sources = [], date, methode }: Props) {
  return (
    <span className={`src-tag${statut === 'incertain' ? ' src-warn' : ''}`}>
      <span className={`src-dot src-${statut}`} aria-hidden="true" />
      <span className="cap src-statut">{LABEL[statut]}</span>
      {methode && <span className="src-name">{methode}</span>}
      {sources.map((s, i) => (
        <span key={s.titre + i} className="src-name">
          <span className="src-sep" aria-hidden="true">
            ·
          </span>{' '}
          {s.url ? (
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.titre}
            </a>
          ) : (
            s.titre
          )}
          {s.editeur && <span className="faint">, {s.editeur}</span>}
        </span>
      ))}
      {date && <span className="mono src-date">{frDate(date)}</span>}
    </span>
  );
}
