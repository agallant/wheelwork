import { PLATES } from '../game/plates';
import { buy, cuttable, FINISHES } from '../game/progress';
import { sound } from '../audio';
import { save, update } from '../state';
import { Guineas } from './icons';
import { Page } from './Page';

export function Shop() {
  const s = save.value;
  const purchase = (shelf: 'plates' | 'finishes', id: string, price: number): void => {
    const after = buy(s, shelf, id, price);
    if (!after) return;
    save.value = shelf === 'finishes' ? { ...after, finish: id } : after;
    sound.coins();
  };
  return (
    <Page title="Shop">
      <section class="chapter">
        <h2>Dividing plates</h2>
        <p>
          A plate decides which tooth counts you can cut. Yours make {cuttable(s).length} different
          wheels.
        </p>
        <ul class="wares">
          {PLATES.map((p) => (
            <li key={p.id}>
              <PlateArt counts={p.counts} />
              <h3>{p.name}</h3>
              <p>{p.blurb}</p>
              <Price
                owned={s.plates.includes(p.id)}
                price={p.price}
                onBuy={() => purchase('plates', p.id, p.price)}
                name={p.name}
              />
            </li>
          ))}
        </ul>
      </section>
      <section class="chapter">
        <h2>Finishes</h2>
        <p>For looks only. Every machine in your workshop wears the one you choose.</p>
        <ul class="wares">
          {FINISHES.map((f) => (
            <li key={f.id}>
              <span class={`swatch ${f.id}`} />
              <h3>{f.name}</h3>
              {s.finishes.includes(f.id) ? (
                <button
                  class="btn"
                  aria-pressed={s.finish === f.id}
                  onClick={() => update({ finish: f.id })}
                >
                  {s.finish === f.id ? 'In use' : 'Use this'}
                </button>
              ) : (
                <Price
                  owned={false}
                  price={f.price}
                  onBuy={() => purchase('finishes', f.id, f.price)}
                  name={f.name}
                />
              )}
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}

interface PriceProps {
  owned: boolean;
  price: number;
  name: string;
  onBuy(): void;
}

export function Price({ owned, price, name, onBuy }: PriceProps) {
  if (owned) return <p class="owned">Yours</p>;
  const short = price - save.value.guineas;
  return (
    <button class="btn" disabled={short > 0} onClick={onBuy}>
      <Guineas n={price} />
      {short > 0 ? `${short} short` : 'Buy'}
      <span class="sr"> {name}</span>
    </button>
  );
}

/** A plate's rings of holes: one ring for every so many counts it offers. */
function PlateArt({ counts }: { counts: readonly number[] }) {
  const rings = Array.from(
    { length: 7 },
    (_, i) => counts[Math.floor((i / 6) * (counts.length - 1))]!,
  );
  return (
    <svg class="plate-art" viewBox="-50 -50 100 100" aria-hidden="true">
      <circle r="49" />
      {rings.map((n, i) => {
        const r = 14 + i * 5;
        const gap = (2 * Math.PI * r) / n;
        return <circle key={i} r={r} class="holes" style={{ strokeDasharray: `0 ${gap}` }} />;
      })}
      <circle r="5" class="bore" />
    </svg>
  );
}
