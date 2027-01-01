import { useEffect, useRef } from 'preact/hooks';

interface Props {
  counts: readonly number[];
  value: number;
  onPick(teeth: number): void;
}

/** The rack of tooth counts the player can cut: swipe along it and tap one. */
export function ToothStrip({ counts, value, onPick }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const i = counts.indexOf(value);
  const nearest = (dir: 1 | -1): number | undefined =>
    dir === 1 ? counts.find((c) => c > value) : counts.findLast((c) => c < value);
  const [down, up] = [nearest(-1), nearest(1)];

  useEffect(() => {
    const s = strip.current!;
    const button = s.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (button) s.scrollLeft = button.offsetLeft - s.clientWidth / 2 + button.offsetWidth / 2;
  }, [value, counts]);

  return (
    <div class="teeth" role="group" aria-label="Teeth on this wheel">
      <button
        class="step"
        disabled={down === undefined}
        onClick={() => onPick(down!)}
        aria-label="Fewer teeth"
      >
        −
      </button>
      <div class="strip" ref={strip}>
        {i < 0 && (
          <button aria-pressed="true" class="tooth">
            {value}
          </button>
        )}
        {counts.map((c) => (
          <button key={c} class="tooth" aria-pressed={c === value} onClick={() => onPick(c)}>
            {c}
          </button>
        ))}
      </div>
      <button
        class="step"
        disabled={up === undefined}
        onClick={() => onPick(up!)}
        aria-label="More teeth"
      >
        +
      </button>
    </div>
  );
}
