# electrical-assembly-simulator — instructions for agents

## What this is

A 2D simulator of the wiring panel used in class: devices clip onto DIN rails, wires run from terminal to terminal, the circuit can be powered and is checked against its schematic. Its purpose is to learn to **wire well** for the practical exams of an industrial robotics course. The design and the roadmap live in [README.md](README.md).

## Language

Talk to the owner in Spanish. Code, comments, commits and repo docs are in English. UI text is in Spanish, with the course's terms.

| Spanish (UI) | Code |
|---|---|
| pieza | `Device` (never "component", to avoid clashing with Angular) |
| borne | `Terminal` |
| borna | `TerminalBlock` |
| puente | `Jumper` |
| cable | `Wire` |
| montaje | `Assembly` |
| almacén | parts bin |
| carril DIN | `Rail` |
| canaleta | `Duct` |
| red | `Net` |
| orden de trabajo | `WorkOrder` |
| corrector | `Checker` |

## Stack

- Angular 22: standalone, zoneless, signals, OnPush (the default), `input()`/`output()` and `inject()`. Drawing in SVG, in millimetres.
- Core in pure TypeScript under `src/core/`.
- Vitest and fast-check. ESLint with typescript-eslint `strictTypeChecked` and angular-eslint. Prettier.
- No backend: localStorage plus JSON export. Hosting on Vercel. GitHub `Joaquinrs05/electrical_assembly_simulator`, public, MIT.

## Hard rules

1. **Headless core.** Nothing in `src/core/` imports Angular, the app or any package, and it uses no DOM, timers, wall clock or `console`. Time comes in as `dt`. `tsconfig.core.json` and ESLint enforce it.
2. **Real class devices.** Catalog entries copy the hardware of the class panel. Every `DeviceDef` records where its terminal numbering comes from (`source`) and whether it was checked on the real device (`verified`). Never mark numbering as verified without a photo or datasheet.
3. **Millimetres** for every length in the geometry (18 mm DIN module, 35 mm rail). Values in other units carry a suffix, such as `delayS`.
4. **Versioned saves.** Saved assemblies are JSON with a `version`. Changing the format needs a migration and a test.
5. **No new dependency** without the owner's approval.
6. **Never weaken a guardrail** to get green: a lint rule, tsconfig strictness, the coverage threshold or CI. If one blocks you, stop and explain.
7. **Nothing personal in the repo.** Never commit the teacher's documents, practice reports, the review sheet or photos with names. Check `.cad` files for personal data before adding them.

## Angular and SVG

- Components drawn inside the `<svg>` use attribute selectors on a `<g>` (`g[app-device]`), and the root elements of their templates carry the `svg:` prefix (`<svg:rect>`), so Angular creates them in the SVG namespace.
- Dragging and wiring use pointer events. Screen coordinates are converted to millimetres with `getScreenCTM().inverse()`. The SVG has `touch-action: none` so it works on a phone.
- Components are thin: placing, snapping, wiring and simulating are core functions with tests.

## Process

- **One phase = one branch** `fase-N-slug` and one PR to `main`. Never commit to `main` directly.
- **Stop at the end of each phase**, not after each task. Report to the owner in Spanish what changed, how to try it and what comes next, then wait for "sigue".
- **Before F3a, F3b and F4**, write a short phase plan first, because they carry design decisions.
- **Definition of done** for every commit:
  - core tests written first and seen failing;
  - `npm run verify` green;
  - core coverage at 90 % or more;
  - one conventional commit, `type(scope): summary`, with a `Co-Authored-By` trailer.
- **Clean code limits**, enforced by ESLint: functions of at most 40 lines, at most 4 parameters (otherwise an options object), cyclomatic complexity of at most 10, and no boolean flag parameters.
- **Closing a phase:** update the roadmap status in the README.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Dev server on http://localhost:4200 |
| `npm run build` | Production build into `dist/electrical-assembly-simulator/browser` |
| `npm test` | Core tests, then app tests |
| `npm run test:core` | Vitest in Node for `src/core`, with the 90 % coverage gate |
| `npm run test:app` | `ng test` (Vitest with jsdom) for `src/app` |
| `npm run typecheck` | `tsc` on the app, app-spec, core, core-spec and tools projects |
| `npm run lint` | ESLint over the repo; any warning fails |
| `npm run format` | Prettier writes the formatting |
| `npm run verify:fast` | `typecheck`, `lint` and `test:core` |
| `npm run verify` | `format:check`, `verify:fast`, `test:app` and `build`; CI runs this |
