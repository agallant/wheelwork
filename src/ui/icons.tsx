/** Line icons, drawn on a 24-unit grid to match the interface's lettering. */
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 5 5v3',
  letter: 'M3 6h18v12H3zM3 7l9 7 9-7',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  close: 'M6 6l12 12M18 6L6 18',
  mesh: 'M8 12a4 4 0 1 1-.01 0M17 12a3.5 3.5 0 1 1-.01 0M12 12h1',
  stack:
    'M4 15c0 1.7 3.600 3 8 3s8-1.300 8-3M4 15c0-1.700 3.600-3 8-3s8 1.300 8 3M7 8c0 1.100 2.200 2 5 2s5-.900 5-2-2.200-2-5-2-5 .900-5 2z',
  hand: 'M12 20V5M12 3l2.500 4h-5zM9.500 17a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  tidy: 'M12 4a8 8 0 1 1-7.500 5.200M4 4v5.500h5.500',
  gear: 'M12 8.500a3.500 3.500 0 1 0 .01 0M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.800 2.800M16.200 16.200L19 19M19 5l-2.800 2.800M7.800 16.200L5 19',
  tick: 'M5 13l4.500 4.500L19 7',
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

/** A row of three stars; `say` adds a spoken version. */
export function StarRow({ stars, say = true }: { stars: readonly boolean[]; say?: boolean }) {
  const n = stars.filter(Boolean).length;
  return (
    <span
      class="stars"
      role={say ? 'img' : undefined}
      aria-label={say ? `${n} of 3 stars` : undefined}
    >
      {stars.map((on, i) => (
        <svg key={i} class={on ? 'star on' : 'star'} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.500l2.900 6.200 6.600.800-4.900 4.600 1.300 6.700L12 17.500l-5.900 3.300 1.300-6.700L2.500 9.500l6.600-.800z" />
        </svg>
      ))}
    </span>
  );
}

export const Guineas = ({ n }: { n: number }) => (
  <span class="guineas">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.500" />
    </svg>
    {n}
    <span class="sr"> guineas</span>
  </span>
);
