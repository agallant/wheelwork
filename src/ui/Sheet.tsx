import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Icon } from './icons';

interface Props {
  title: string;
  onClose(): void;
  children: ComponentChildren;
  /** Extra class for the panel. */
  kind?: string;
}

/** A dialog over the current screen. The browser handles focus and the Escape key. */
export function Sheet({ title, onClose, children, kind = '' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // It has to close before it leaves the page, or focus doesn't go back to where it was.
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      class={`sheet ${kind}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div class="sheet-body">
        <header>
          <h2>{title}</h2>
          <button class="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
