import { useState } from 'preact/hooks';
import { doneCount, newSave, parseSave, totalStars, type Save } from '../game/progress';
import { replaceSave, save, today, update } from '../state';
import { download } from './download';
import { Page } from './Page';
import { Sheet } from './Sheet';

export function Settings() {
  const s = save.value;
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<{ next: Save; verb: string } | null>(null);

  const open = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    // A file can vanish between being chosen and being read.
    const next = parseSave(await file.text().catch(() => ''));
    if (next) setPending({ next, verb: 'Open this workshop' });
    else setMessage('That file isn’t a Wheelwork workshop.');
  };

  const toggle = (key: 'sound' | 'haptics', label: string) => (
    <label class="switch">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={s.settings[key]}
        onChange={(e) => update({ settings: { ...s.settings, [key]: e.currentTarget.checked } })}
      />
    </label>
  );

  return (
    <Page title="Settings">
      <section class="chapter">
        {toggle('sound', 'Sound')}
        {toggle('haptics', 'Vibration')}
      </section>
      <section class="chapter">
        <h2>Your workshop</h2>
        <p>
          Everything you’ve built is kept on this device and nowhere else. Save a copy now and then,
          or to move to another device.
        </p>
        <div class="row">
          <button
            class="btn primary"
            onClick={() =>
              download(`wheelwork-${today.value}.json`, 'application/json', JSON.stringify(s))
            }
          >
            Save a copy
          </button>
          <label class="btn file">
            Open a copy
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                void open(e.currentTarget.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>
          <button
            class="btn danger"
            onClick={() => setPending({ next: newSave(), verb: 'Start again' })}
          >
            Start again
          </button>
        </div>
        <p role="status">{message}</p>
      </section>
      <section class="chapter">
        <h2>About</h2>
        <p>
          The gearing is exact, and the sky comes from the Jet Propulsion Laboratory’s planetary
          elements and Jean Meeus’s lunar theory. Nothing leaves your device.
        </p>
        <p class="build">
          Build {__BUILD_SHA__} ({__BUILD_LABEL__}) ·{' '}
          <a href="https://github.com/agallant/wheelwork">Source</a>
        </p>
      </section>
      {pending && (
        <Sheet title={`${pending.verb}?`} onClose={() => setPending(null)}>
          <p>
            This replaces the workshop on this device, which has {doneCount(s)} finished commissions
            and {totalStars(s)} stars.
            {totalStars(pending.next) > 0 && ` The new one has ${totalStars(pending.next)} stars.`}
          </p>
          <div class="row">
            <button class="btn" onClick={() => setPending(null)}>
              Keep what I have
            </button>
            <button
              class="btn danger"
              onClick={() => {
                replaceSave(pending.next);
                setPending(null);
                setMessage('Done.');
              }}
            >
              {pending.verb}
            </button>
          </div>
        </Sheet>
      )}
    </Page>
  );
}
