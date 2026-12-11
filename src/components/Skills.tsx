import { median, successRate } from '../engine/state';
import type { Etat } from '../engine/types';
import './skills.css';

export interface SkillOption {
  id: string;
  name: string;
}

/** Choix des compétences : « Tout » ou une seule. */
export function SkillChips({ options, value, onChange }: { options: SkillOption[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Compétence">
      <button type="button" role="radio" aria-checked={value === null} className={`chip${value === null ? ' on' : ''}`} onClick={() => onChange(null)}>
        Tout, au plus faible
      </button>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={`chip${value === o.id ? ' on' : ''}`} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

/** Échelle d'échelons 1 à 5, en losanges. */
export function EchelonMarks({ value }: { value: number }) {
  return (
    <span className="ech" aria-label={`Échelon ${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i + 1));
        return (
          <span key={i} className="ech-d">
            <span style={{ transform: `scaleX(${fill})` }} />
          </span>
        );
      })}
    </span>
  );
}

/** Tableau des compétences d'un module : échelon, réussite récente, médiane des temps justes. */
export function SkillTable({ etat, options, eopn }: { etat: Etat; options: SkillOption[]; eopn: (id: string) => string }) {
  return (
    <table className="skills">
      <thead>
        <tr>
          <th className="cap">Compétence</th>
          <th className="cap">Échelon</th>
          <th className="cap num">Réussite</th>
          <th className="cap num">Médiane</th>
          <th className="cap num">Réponses</th>
        </tr>
      </thead>
      <tbody>
        {options.map((o) => {
          const sk = etat.skills[o.id];
          const rate = successRate(sk);
          const med = sk ? median(sk.temps) : 0;
          return (
            <tr key={o.id}>
              <td>
                <span className="skills-name">{o.name}</span>
                <span className="mono faint skills-eopn">{eopn(o.id)}</span>
              </td>
              <td>
                <EchelonMarks value={sk?.echelon ?? 1} />
              </td>
              <td className="mono num">{rate === null ? '—' : `${Math.round(rate * 100)} %`}</td>
              <td className="mono num">{med ? `${(med / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : '—'}</td>
              <td className="mono num">{sk?.n ?? 0}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
