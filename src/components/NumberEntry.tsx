import { useEffect, useRef } from 'react';
import './exercise.css';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  state?: '' | 'ok' | 'bad';
  /** Réponse négative possible : ajoute une touche ± au pavé. */
  signe?: boolean;
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', '⌫'];

/** Saisie d'un nombre : clavier physique sur ordinateur, pavé tactile sur téléphone. */
export function NumberEntry({ value, onChange, onSubmit, disabled = false, state = '', signe = false }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!disabled && window.matchMedia('(pointer: fine)').matches) ref.current?.focus();
  }, [disabled]);

  const press = (k: string) => {
    if (disabled) return;
    if (k === '⌫') onChange(value.slice(0, -1));
    else if (k === '±') onChange(value.startsWith('-') ? value.slice(1) : `-${value}`);
    else if (k === ',' && value.includes(',')) return;
    else if (value.length < 10) onChange(value + k);
  };

  return (
    <div className="entry">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && value.trim()) onSubmit();
        }}
      >
        <input
          ref={ref}
          className={`entry-field mono ${state}`}
          inputMode="none"
          autoComplete="off"
          aria-label="Ta réponse"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9,.\-\s]/g, ''))}
          placeholder="…"
        />
      </form>
      <div className="keypad" aria-hidden={disabled}>
        {KEYS.map((k) => (
          <button key={k} type="button" className="key mono" onClick={() => press(k)} disabled={disabled} tabIndex={-1}>
            {k}
          </button>
        ))}
        {signe && (
          <button type="button" className="key mono" onClick={() => press('±')} disabled={disabled} tabIndex={-1} aria-label="Changer le signe">
            ±
          </button>
        )}
        <button type="button" className={`key key-go${signe ? ' key-go2' : ''}`} onClick={() => !disabled && value.trim() && onSubmit()} disabled={disabled || !value.trim()} tabIndex={-1}>
          Valider
        </button>
      </div>
    </div>
  );
}
