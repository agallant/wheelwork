import type { ComponentChildren } from 'preact';
import { totalStars } from '../game/progress';
import { go, save } from '../state';
import { Guineas, Icon } from './icons';

/** What the player has: shown at the top of every page. */
export function Purse() {
  return (
    <p class="purse">
      <span class="total-stars">
        <svg class="star on" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.300-6.7L2.500 9.500l6.600-.800z" />
        </svg>
        {totalStars(save.value)}
        <span class="sr"> stars</span>
      </span>
      <Guineas n={save.value.guineas} />
    </p>
  );
}

interface Props {
  title: string;
  lede?: string;
  children: ComponentChildren;
}

/** A scrolling page with a way back to the workshop. */
export function Page({ title, lede, children }: Props) {
  return (
    <main class="page">
      <header class="bar">
        <button class="icon-btn" aria-label="Back to the workshop" onClick={() => go('')}>
          <Icon name="back" />
        </button>
        <h1>{title}</h1>
        <Purse />
      </header>
      <div class="page-body">
        {lede && <p class="lede">{lede}</p>}
        {children}
      </div>
    </main>
  );
}
