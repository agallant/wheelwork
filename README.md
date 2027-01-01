# Wheelwork

A clockmaking game for phones and tablets. You take commissions for astronomical clocks, cut the
gears yourself, and then put each machine through the Test of Time: the centuries race past until
your clock disagrees with the sky. Everything in it is real gearing and real astronomy.

**Play it: <https://agallant.github.io/wheelwork/>**

There is no account and no server. It works offline after the first visit, and your workshop
stays on your device.

## Status

Under construction. This is the plan, and the list gets ticked off as it lands:

- [ ] **The bench**: build gear trains by hand, with teeth that mesh exactly.
- [ ] **Commissions**: patrons, fees and stars, scored by how many years your clock stays true and
      how little brass it takes. Better dividing plates let you cut harder tooth counts.
- [ ] **The grand orrery**: a 3D brass solar system, driven by the trains you built.
- [ ] **The uneven sky**: epicyclic gearing and the pin and slot, the trick in the Antikythera
      mechanism that makes a hand speed up and slow down like the real Moon.
- [ ] **The museum**: historic machines, rebuilt with their documented tooth counts.
- [ ] **Daily commission**, hallmarks to earn, and a workshop file to back up.
- [ ] **Cut it for real**: export your gears as SVG or STL.

## Install it

- **iPhone or iPad**: open the link in Safari, tap Share, then *Add to Home Screen*.
- **Android**: open it in Chrome, tap the menu, then *Install app*.
- **Desktop**: use the install icon in the address bar of Chrome or Edge.

## Run it locally

Needs Node 24 or newer (see `.nvmrc`).

```sh
npm install
npm run dev        # development server
npm test           # unit tests
npm run typecheck
npm run lint       # npm run format fixes the formatting half
npm run build      # static site in dist/
npm run preview    # serve dist/, service worker included
```

## Stack

- **TypeScript** and **Vite**, built to a static site.
- **Preact** with signals for the interface: a few kilobytes, so the first load stays small.
- **vite-plugin-pwa** (Workbox) for the offline app shell.
- **Vitest** for tests. The gearing, astronomy and game rules are plain functions with no DOM, so
  they are tested directly.

| Path | What's there |
| --- | --- |
| `src/core/` | Gear geometry and the mathematics of trains |
| `src/ui/` | Screens and components |
| `scripts/icons.ts` | Draws the app icon from the same gear geometry |

Changes go through the pipeline described in [.github/setup/README.md](.github/setup/README.md).

Fonts: Marcellus and Alegreya Sans, both under the SIL Open Font License.
