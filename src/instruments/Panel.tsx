import type { FlightState } from '../gen/instruments';
import { GAUGE_ORDER, GAUGE_SHORT, Gauge, type GaugeKind } from './Gauge';
import './panel.css';

interface Props {
  st: FlightState;
  focus?: GaugeKind | null;
  selected?: GaugeKind | null;
  onSelect?: (k: GaugeKind) => void;
  animate?: boolean;
  /** Sur téléphone, n'afficher que le cadran demandé, en grand */
  soloOnPhone?: boolean;
  /** État affiché cadran par cadran, distinct de l'état vrai (pannes) ; absent = st. */
  affiche?: Partial<Record<GaugeKind, FlightState>>;
  /** Cadrans à marquer (correction d'une panne). */
  marques?: GaugeKind[];
}

/** Planche de bord : les six instruments de base en T, sur un panneau métallique. */
export function Panel({ st, focus = null, selected = null, onSelect, animate = true, soloOnPhone = false, affiche, marques }: Props) {
  return (
    <div className={`panel-metal${soloOnPhone && focus ? ' solo' : ''}`}>
      <svg className="screws" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <g>
          <circle cx="2" cy="3" r="0.9" />
          <circle cx="98" cy="3" r="0.9" />
          <circle cx="2" cy="97" r="0.9" />
          <circle cx="98" cy="97" r="0.9" />
        </g>
      </svg>
      <div className="six">
        {GAUGE_ORDER.map((k) => {
          const isFocus = focus === k;
          const isSel = selected === k;
          const Tag = onSelect ? 'button' : 'div';
          return (
            <Tag
              key={k}
              className={`inst${isFocus ? ' is-focus' : ''}${isSel ? ' is-sel' : ''}${focus && !isFocus ? ' is-other' : ''}${marques?.includes(k) ? ' is-faux' : ''}`}
              {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(k), 'aria-label': GAUGE_SHORT[k], 'aria-pressed': isSel } : {})}
            >
              <div className="inst-face">
                <Gauge kind={k} st={affiche?.[k] ?? st} animate={animate} />
              </div>
              <span className="inst-label">{GAUGE_SHORT[k]}</span>
            </Tag>
          );
        })}
      </div>
    </div>
  );
}
