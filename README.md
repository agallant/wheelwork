# Wheelwork

A clockmaking game for phones and tablets. You take commissions for astronomical clocks, cut the
gears yourself, and then put each machine through the Test of Time: the centuries race past until
your clock disagrees with the sky. Everything in it is real gearing and real astronomy.

**Play it: <https://agallant.github.io/wheelwork/>**

There is no account and no server. It works offline after the first visit, and your workshop
stays on your device.

## What's in it

- **The bench**: build gear trains by hand on a 3D bench. Every tooth is a true involute and every
  pair meshes.
- **Thirty commissions** in six chapters, from a roasting jack to the Moon's nodes. Stars come from
  how many years your clock stays true and how little brass it takes. The fees buy dividing plates,
  which let you cut harder tooth counts.
- **Turning arms and pins in slots**: epicyclic gearing for ratios no plain train can reach, and the
  trick in the Antikythera mechanism that makes a hand speed up and slow down like the real Moon.
- **The grand orrery**: a brass solar system driven by the trains you built, compared with the real
  sky as it runs.
- **The museum**: four historic machines, each with one wheel lost. Work out its teeth from the
  evidence and the machine runs again.
- **A daily commission**, the same rack of wheels for everyone, and hallmarks to earn.
- **Make it for real**: save any machine as an SVG to cut or an STL to print.

Your workshop can be saved to a file and opened on another device from Settings.

## Install it

- **iPhone or iPad**: open the link in Safari, tap Share, then _Add to Home Screen_.
- **Android**: open it in Chrome, tap the menu, then _Install app_.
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

| Path                         | What's there                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `src/core/`                  | Gear geometry, the mathematics of trains, and files for cutting and printing |
| `src/sky/`                   | Where the planets and the Moon are                                           |
| `src/game/`                  | The bench, commissions, scoring, the daily and the save                      |
| `src/orrery/`, `src/museum/` | The machines on those two screens                                            |
| `src/gl/`, `src/scene/`      | A small WebGL2 renderer, and how a mechanism becomes parts to draw           |
| `src/ui/`                    | Screens and components                                                       |
| `scripts/stars.ts`           | Prints the best trains for each commission, for setting its stars            |
| `scripts/icons.ts`           | Draws the app icon from the same gear geometry                               |

Changes go through the pipeline described in [.github/setup/README.md](.github/setup/README.md).

Fonts: Marcellus and Alegreya Sans, both under the SIL Open Font License.
