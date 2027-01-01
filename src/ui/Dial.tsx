import type { DialFace } from '../game/commissions';

const pol = (r: number, turn: number): [number, number] => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return [r * Math.cos(a), r * Math.sin(a)];
};
const at = (r: number, turn: number): string =>
  pol(r, turn)
    .map((v) => v.toFixed(2))
    .join(' ');

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const SIGNS = ['Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface FaceSpec {
  labels: string[];
  ticks: number;
  major: number;
  /** Labels sit in the middle of their divisions and not on the lines. */
  between?: boolean;
}

const FACES: Record<DialFace, FaceSpec> = {
  plain: { labels: [], ticks: 60, major: 15 },
  hours: { labels: ROMAN, ticks: 60, major: 5 },
  seconds: {
    labels: ['60', '5', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'],
    ticks: 60,
    major: 5,
  },
  week: { labels: DAYS, ticks: 7, major: 1, between: true },
  moon: { labels: ['New', '', '', '', 'Full', '', '', ''], ticks: 59, major: 59 },
  tide: { labels: ['High', '', 'Ebb', '', 'Low', '', 'Flow', ''], ticks: 48, major: 6 },
  year: { labels: MONTHS, ticks: 12, major: 1, between: true },
  zodiac: { labels: SIGNS, ticks: 72, major: 6, between: true },
  months: { labels: [], ticks: 47, major: 47 },
  saros: { labels: [], ticks: 56, major: 14 },
};

interface Props {
  face: DialFace;
  /** Where the machine's hand points, in turns. */
  hand: number;
  /** Where it ought to point. */
  truth: number;
  label: string;
}

/** An enamel dial with the machine's hand in blue and the truth as a ghost behind it. */
export function Dial({ face, hand, truth, label }: Props) {
  const spec = FACES[face];
  return (
    <svg class="dial" viewBox="-110 -110 220 220" role="img" aria-label={label}>
      <circle r="107" fill="#8a6226" />
      <circle r="104" fill="#d9a94e" />
      <circle r="99" fill="#f3ead6" />
      <circle r="93" fill="none" stroke="#3b3326" stroke-width="0.6" />
      <circle r="86" fill="none" stroke="#3b3326" stroke-width="0.6" />
      {Array.from({ length: spec.ticks }, (_, i) => {
        const big = i % spec.major === 0;
        return (
          <path
            key={i}
            d={`M${at(93, i / spec.ticks)}L${at(big ? 82 : 86, i / spec.ticks)}`}
            stroke="#3b3326"
            stroke-width={big ? 1.8 : 0.8}
          />
        );
      })}
      {spec.labels.map((text, i) => {
        const turn = (i + (spec.between ? 0.5 : 0)) / spec.labels.length;
        const [x, y] = pol(70, turn);
        return (
          <text key={i} x={x} y={y} class="dial-text">
            {text}
          </text>
        );
      })}
      {face === 'moon' &&
        Array.from({ length: 8 }, (_, i) => (
          <MoonPhase key={i} phase={i / 8} at={pol(48, i / 8)} />
        ))}
      <path
        d="M-2 12L-1.500 -78 0 -90 1.500 -78 2 12z"
        class="ghost"
        transform={`rotate(${truth * 360})`}
      />
      <g transform={`rotate(${hand * 360})`}>
        <path d="M-2.500 18L-1.800 -58 -6 -66 0 -88 6 -66 1.800 -58 2.500 18z" fill="#1d3f8f" />
      </g>
      <circle r="6" fill="#1d3f8f" />
      <circle r="2.200" fill="#d9a94e" />
    </svg>
  );
}

function MoonPhase({ phase, at: [x, y] }: { phase: number; at: [number, number] }) {
  const r = 7;
  // The lit part is bounded by the limb on one side and by half an ellipse on the other.
  const waxing = phase <= 0.5;
  const k = Math.cos(phase * 2 * Math.PI) * r;
  const limb = waxing ? 1 : 0;
  const inner = k > 0 === waxing ? 0 : 1;
  const d = `M0 ${-r}A${r} ${r} 0 0 ${limb} 0 ${r}A${Math.abs(k).toFixed(2)} ${r} 0 0 ${inner} 0 ${-r}`;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}>
      <circle r={r} fill="#27303a" />
      <path d={d} fill="#f6e7b8" />
    </g>
  );
}
