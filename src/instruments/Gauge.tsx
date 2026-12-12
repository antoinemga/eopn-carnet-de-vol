import { useId } from 'react';
import { turnRate, type FlightState } from '../gen/instruments';
import { AI_SCALE, AI_TRI, ALT, ASI, HDG, NEEDLE, NEEDLE_SHORT, NEEDLE_THIN, TC, VSI, asA, vsA, type Label } from './geometry';

export type GaugeKind = 'asi' | 'ai' | 'alt' | 'tc' | 'hdg' | 'vsi';

export const GAUGE_ORDER: GaugeKind[] = ['asi', 'ai', 'alt', 'tc', 'hdg', 'vsi'];
export const GAUGE_SHORT: Record<GaugeKind, string> = {
  asi: 'Anémomètre',
  ai: 'Horizon',
  alt: 'Altimètre',
  tc: 'Virage et bille',
  hdg: 'Cap',
  vsi: 'Variomètre',
};

interface Props {
  kind: GaugeKind;
  st: FlightState;
  animate?: boolean;
  size?: number | string;
}

const rot = (a: number) => `rotate(${Math.round(a * 10) / 10}deg)`;

function Labels({ labels }: { labels: Label[] }) {
  return (
    <g fontFamily="Jost, sans-serif" fontWeight={700} fill="#FFFFFF" textAnchor="middle">
      {labels.map((l, i) => (
        <text key={`${i}-${l.t}`} x={l.x} y={l.y} fontSize={l.s} transform={l.tr}>
          {l.t}
        </text>
      ))}
    </g>
  );
}

function Needle({ angle, d, trans }: { angle: number; d: string; trans: string }) {
  return (
    <g style={{ transformBox: 'view-box', transformOrigin: '110px 110px', transform: rot(angle), transition: trans }}>
      <path d={d} fill="#FFFFFF" stroke="#000" strokeWidth={0.8} />
    </g>
  );
}

/** Un instrument réaliste, en SVG vectoriel, piloté par l'état de vol. */
export function Gauge({ kind, st, animate = true, size = '100%' }: Props) {
  const id = useId().replace(/:/g, '');
  const trans = animate ? 'transform .7s cubic-bezier(.3,.7,.2,1)' : 'none';
  return (
    <svg width={size} height={size} viewBox="0 0 220 220" role="img" aria-label={GAUGE_SHORT[kind]} style={{ display: 'block' }}>
      <defs>
        <radialGradient id={`bz${id}`} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#4A4E55" />
          <stop offset="1" stopColor="#0E0F11" />
        </radialGradient>
        <radialGradient id={`gl${id}`} cx="0.3" cy="0.2" r="0.7">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.16" />
          <stop offset="0.6" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`cl${id}`}>
          <circle cx="110" cy="110" r="92" />
        </clipPath>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#174F93" />
          <stop offset="1" stopColor="#4E9AD8" />
        </linearGradient>
        <linearGradient id={`gnd${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9A6A3A" />
          <stop offset="1" stopColor="#5A3818" />
        </linearGradient>
      </defs>
      <circle cx="110" cy="110" r="109" fill={`url(#bz${id})`} />
      <circle cx="110" cy="110" r="96" fill="#0A0A0B" stroke="#000" strokeWidth="2" />

      {kind === 'ai' && (
        <>
          <g clipPath={`url(#cl${id})`}>
            <g
              style={{
                transformBox: 'view-box',
                transformOrigin: '110px 110px',
                transform: `rotate(${-st.bank}deg) translateY(${st.pitch * 4}px)`,
                transition: trans,
              }}
            >
              <rect x="-150" y="-260" width="520" height="370" fill={`url(#sky${id})`} />
              <rect x="-150" y="110" width="520" height="380" fill={`url(#gnd${id})`} />
              <path d="M-150 110 L370 110" stroke="#FFFFFF" strokeWidth="2.2" />
              <path
                d="M100 90 L120 90 M92 70 L128 70 M100 50 L120 50 M92 30 L128 30 M100 130 L120 130 M92 150 L128 150 M100 170 L120 170 M92 190 L128 190"
                stroke="#FFFFFF"
                strokeWidth="1.6"
              />
              <g fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#FFFFFF" textAnchor="middle">
                <text x="80" y="73">10</text>
                <text x="140" y="73">10</text>
                <text x="80" y="33">20</text>
                <text x="140" y="33">20</text>
                <text x="80" y="153">10</text>
                <text x="140" y="153">10</text>
                <text x="80" y="193">20</text>
                <text x="140" y="193">20</text>
              </g>
              <path d="M110 24 L104 34 L116 34 Z" fill="#FFFFFF" />
            </g>
          </g>
          <path d={AI_SCALE} stroke="#FFFFFF" strokeWidth="2.2" fill="none" />
          <g fill="#FFFFFF">
            <path d="M110 22 L105 12 L115 12 Z" />
            <path d={AI_TRI} />
          </g>
          <path d="M58 112 L92 112 L100 122 M162 112 L128 112 L120 122" fill="none" stroke="#FF8A1F" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="110" cy="112" r="4" fill="#FF8A1F" />
          <path d="M110 112 L110 150" stroke="#FF8A1F" strokeWidth="2" />
          <rect x="96" y="196" width="28" height="14" rx="3" fill="#1A1B1E" stroke="#3A3D42" />
        </>
      )}

      {kind === 'asi' && (
        <>
          <g stroke="#FFFFFF" fill="none">
            <path d={ASI.ticks} strokeWidth="1.6" />
            <path d={ASI.major} strokeWidth="3" />
          </g>
          {ASI.arcs.map((a) => (
            <path key={a.c} d={a.d} stroke={a.c} strokeWidth={a.w} fill="none" />
          ))}
          <Labels labels={ASI.labels} />
          <text x="110" y="150" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={700} fontSize="10" letterSpacing="1.5" fill="#D9D9D9">
            AIRSPEED
          </text>
          <text x="110" y="162" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={500} fontSize="8" letterSpacing="1" fill="#9A9A9A">
            KNOTS
          </text>
          <Needle angle={asA(st.spd)} d={NEEDLE} trans={trans} />
          <circle cx="110" cy="110" r="7" fill="#1A1A1A" stroke="#555" />
        </>
      )}

      {kind === 'alt' && (
        <>
          <g stroke="#FFFFFF" fill="none">
            <path d={ALT.ticks} strokeWidth="1.6" />
            <path d={ALT.major} strokeWidth="3" />
          </g>
          <Labels labels={ALT.labels} />
          <text x="110" y="82" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={700} fontSize="10" letterSpacing="1.5" fill="#D9D9D9">
            ALT
          </text>
          <text x="110" y="146" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={500} fontSize="8" letterSpacing="1" fill="#9A9A9A">
            100 FEET
          </text>
          <rect x="150" y="102" width="34" height="16" rx="2" fill="#000" stroke="#555" />
          <text x="167" y="114" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fill="#FFFFFF">
            1013
          </text>
          <Needle angle={(st.alt / 100_000) * 360} d={NEEDLE_THIN} trans={trans} />
          <Needle angle={((st.alt % 10_000) / 10_000) * 360} d={NEEDLE_SHORT} trans={trans} />
          <Needle angle={((st.alt % 1000) / 1000) * 360} d={NEEDLE} trans={trans} />
          <circle cx="110" cy="110" r="7" fill="#1A1A1A" stroke="#555" />
        </>
      )}

      {kind === 'vsi' && (
        <>
          <g stroke="#FFFFFF" fill="none">
            <path d={VSI.ticks} strokeWidth="1.6" />
            <path d={VSI.major} strokeWidth="3" />
          </g>
          <Labels labels={VSI.labels} />
          <text x="110" y="74" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={700} fontSize="10" letterSpacing="1.5" fill="#D9D9D9">
            UP
          </text>
          <text x="110" y="150" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={500} fontSize="8" letterSpacing="1" fill="#9A9A9A">
            VERTICAL SPEED
          </text>
          <text x="110" y="161" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={500} fontSize="8" letterSpacing="1" fill="#9A9A9A">
            100 FT/MIN
          </text>
          <Needle angle={vsA(st.vs)} d={NEEDLE} trans={trans} />
          <circle cx="110" cy="110" r="7" fill="#1A1A1A" stroke="#555" />
        </>
      )}

      {kind === 'hdg' && (
        <>
          <g style={{ transformBox: 'view-box', transformOrigin: '110px 110px', transform: rot(-st.hdg), transition: trans }}>
            <g stroke="#FFFFFF" fill="none">
              <path d={HDG.ticks} strokeWidth="1.4" />
              <path d={HDG.major} strokeWidth="2.6" />
            </g>
            <Labels labels={HDG.labels} />
          </g>
          <path d="M110 28 L104 16 L116 16 Z" fill="#FF8A1F" />
          <path d="M110 82 L110 140 M84 108 L136 108 M98 134 L122 134" fill="none" stroke="#FF8A1F" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {kind === 'tc' && (
        <>
          <g stroke="#FFFFFF" fill="none">
            <path d={TC.ticks} strokeWidth="1.6" />
            <path d={TC.major} strokeWidth="3" />
          </g>
          <Labels labels={TC.labels} />
          <text x="110" y="60" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={700} fontSize="9" letterSpacing="1.2" fill="#D9D9D9">
            TURN COORDINATOR
          </text>
          <text x="110" y="140" textAnchor="middle" fontFamily="Jost, sans-serif" fontWeight={500} fontSize="8" letterSpacing="1" fill="#9A9A9A">
            2 MIN
          </text>
          <path d="M62 150 Q110 176 158 150 L158 164 Q110 190 62 164 Z" fill="#E8E2D0" stroke="#000" strokeWidth="1" />
          <path d="M103 155 L103 182 M117 155 L117 182" stroke="#000" strokeWidth="1.6" />
          <circle cx="110" cy="172" r="7" fill="#111" />
          <g
            style={{
              transformBox: 'view-box',
              transformOrigin: '110px 104px',
              transform: rot(Math.max(-35, Math.min(35, (turnRate(st.bank, st.spd) / 3) * 20))),
              transition: trans,
            }}
            fill="#FFFFFF"
          >
            <path d="M50 102 L96 100 L104 94 L116 94 L124 100 L170 102 L170 108 L124 108 L116 114 L104 114 L96 108 L50 108 Z" />
            <circle cx="110" cy="104" r="9" />
            <path d="M108 82 L112 82 L112 94 L108 94 Z" />
          </g>
        </>
      )}

      <circle cx="110" cy="110" r="96" fill={`url(#gl${id})`} />
    </svg>
  );
}
