# Improvement plan

Written for the agent that implements it, who has not seen the analysis behind it. The whole code was read at `main` = `dd5b0a6`; line numbers are from there and move as you work, so find the code by its name.

The decisions are already taken. If something here does not fit what you find in the code, stop and tell the owner; do not improvise another design.

## How to work

1. Read [CLAUDE.md](../CLAUDE.md) first. Its rules win over this plan.
2. There are five phases, A to E. Do them **in order**: each one is a branch from an up-to-date `main` and one PR. Only phase A is different: this plan has no PR of its own, so branch from `plan-de-mejoras` and the plan reaches `main` with that phase. After each phase, stop, report to the owner in Spanish and wait for "sigue". Section F is not yours to start.
3. Each task is one commit: write the test, **see it fail**, make the change, `npm run verify` green, commit.
4. There is no `gh` in this machine. Push the branch and give the owner `https://github.com/Joaquinrs05/electrical_assembly_simulator/pull/new/<branch>` with a description ready to paste.
5. When a task is done, tick it in the table below, in the same commit. When a phase is done, add its row to the roadmap in the README, and fix any sentence of the README that is no longer true.
6. Code, comments and commits in English; texts on screen in Spanish, exactly as written here.

To run one spec while you work:

```sh
npx vitest run --config vitest.core.config.ts src/core/assembly.spec.ts
npx ng test --watch=false --include=src/app/workbench/simulation-store.spec.ts
```

How sure each task is:

- **Tested**: the recipe was tried on a copy of the repo. The new test failed before and passed after, the existing 536 core tests and 180 app tests passed, and so did types and lint. Copy it as it is.
- **Reproduced**: the fault was seen in Chrome or in a test, but the recipe is a design. Follow it and check the result.
- **Read**: found by reading the code, not reproduced. Write the failing test first; if you cannot make it fail, skip the task and say so.

| | Task | Certainty | Size |
|---|---|---|---|
| ☑ | **A1** Deleting a device loses the plate, and the whole panel on reload | Tested | S |
| ☑ | **A2** Rescue the panels A1 already broke | Tested | S |
| ☑ | **A3** Blocked or full browser storage breaks the page | Tested | M |
| ☑ | **A4** A save that cannot be read is overwritten | Tested, its button is a design | S |
| ☑ | **A5** Importing replaces the work without asking; files that fail to read say nothing | Read | S |
| ☑ | **A6** Leaving with an unsaved LOGO program loses it | Read | S |
| ☑ | **A7** An unexpected error says nothing to the user | Read | S |
| ☑ | **B1** The simulation is not solved again when the panel changes; new devices inherit state | Tested | M |
| ☑ | **B2** The hidden fault comes back in the new wire | Tested | S |
| ☑ | **B3** The multimeter's probes stay on devices that are gone | Tested | S |
| ☑ | **B4** Hidden faults that cannot be noticed | Tested | S |
| ☑ | **C1** Shorts under two breakers cut the classroom supply | Tested | M |
| ☑ | **C2** Checking freezes the page with long delays | Tested | S |
| ☑ | **C3** The behaviour test leaves inputs out of the pairs | Tested | S |
| ☑ | **C4** At ×10 short pulses are lost | Tested | S |
| ☑ | **C5** LOGO programs are read without checking their values | Tested | S |
| ☑ | **C6** A saved jumper can join things that are not terminal blocks | Tested | S |
| ☑ | **D1** Delete in the timer's drop-down deletes the timer | Tested | S |
| ☑ | **D2** A cancelled gesture is taken as finished | Read | S |
| ☑ | **D3** Moving a wire by hand saves on every pointer move | Reproduced | M |
| ☑ | **D4** Wire bends are too small for a finger | Reproduced | S |
| ☐ | **D5** Zooming with a touchpad jumps to the limit | Reproduced | S |
| ☐ | **D6** The panel does not adapt when the phone is turned | Reproduced | M |
| ☐ | **D7** The LOGO editor does not take the focus, and Escape does not close it | Reproduced | M |
| ☐ | **D8** Keyboard: some buttons only take Enter, others only Space | Read | S |
| ☐ | **E1** Remove the router and the forms package: 88 kB less | Tested | S |
| ☐ | **E2** Split `device.html` and `logo-editor`, which are over the style budget | Read | L |
| ☐ | **E3** Repeated code | Read | S |
| ☐ | **E4** Exports nobody uses | Read | S |
| ☐ | **E5** Description of the page for search engines and shared links | Read | S |

## Do not touch

This was measured or checked and is fine. "Improving" it only adds risk.

| What | Measured |
|---|---|
| The engine, `advance()` | 0.025 ms on a start-stop; 0.31 ms with 73 devices and 116 wires |
| `wireRoutes()` | 0.2 ms on that same panel |
| A LOGO's scan | 0.27 ms with 200 blocks |
| `reviewAssembly()` | 4 ms on a start-stop |
| Drawing with the power on | under 1 ms of script per frame with 39 devices and 64 wires |
| Dragging a device | 4 ms of script per move on that panel |
| The LOGO test mode | 2 ms per frame with 60 blocks |

- The checker was run on a set of real schematics: with ideal wiring it raises no false alarm, and it notices every wire taken away.
- Also fine: the `.cad` reader and its Windows-1252 decoding, the migrations, the rules of the LOGO blocks, the routing through ducts, and the finger gestures (`Fingers`, `PlateView`, `CanvasView`).
- `NetUnion` in `cade-simu/circuit.ts` looks like `DisjointSets` in `nets.ts`, but it works on numbers and grows. Leave both.
- These are decisions of the owner, not faults: lights work at 24 V and at 230 V; the checker does not demand wire colours beyond the review sheet; there is no motor, thermal relay or offline use.
- Never raise a budget, a limit or a threshold to get green, and never mark a device as `verified`.

---

## Phase A: never lose the work

Branch `fase-a-guardado`, from `plan-de-mejoras`.

### A1. Deleting a device loses the plate the user laid out

**Do this one first: it destroys the user's work.** With a second rail on the plate, delete any device. `removeDevice` (`src/core/assembly.ts:141`) builds the new assembly without `layout`, so the plate goes back to the class one, with one rail. Drawing the devices of the second rail throws `RangeError: The panel has no rail 1.`, and the panel is saved like that. On reload it cannot be read (`invalid-shape`), the page starts with an empty panel, and the next change overwrites what was there. Reproduced in Chrome: 39 devices before, 1 after reloading.

**Change:**

```ts
  return ok({
    ...assembly,
    devices: assembly.devices.filter((device) => device.id !== id),
```

**Tests** in `assembly.spec.ts`:

1. Add a rail with `addRail`, a lamp on rail 1 and another on rail 0; remove the one on rail 0. `panelOf(left).rails` has 2 rails, and `parseAssembly(serializeAssembly(left))` gives back `left`.
2. A guard for the future: for each edit in `assembly.ts` (`addDevice`, `moveDevice`, `removeDevice`, `addWire`, `removeWire`, `addJumper`, `removeJumper`, `setDelay`, `setTimerMode`, `renameDevice`) on an assembly that has a `layout`, the result has the same `layout`. Use `it.each`.

### A2. Rescue the panels A1 already broke

There may be panels in people's browsers, or exported files, that A1 left without their plate. Today they are refused. A panel saved without `layout` but with devices on rail 1 cannot come from anywhere else, so it is safe to give it the old lower rail, as is already done for versions 1 to 4. No format version changes: nothing that was readable is read differently.

**Change** in `readPlate` (`src/core/plate-io.ts`). It is written this way because the complexity limit is 10:

```ts
  const version = root['version'];
  const since = (first: number): boolean => typeof version === 'number' && version >= first;
  if (since(LAYOUT_SAVED) && root['layout'] !== undefined) {
    return readLayout(root['layout']);
  }
  if (since(EXTRAS_LISTED) && !since(LAYOUT_SAVED)) {
    const listed = root['extras'] ?? [];
    return Array.isArray(listed) && listed.every(isOldExtra) ? withExtras(listed) : null;
  }
  return withExtras(usesLowerRail(devices) ? ['lower-rail'] : []);
```

Say in the function's comment that a panel of version 8 or later with devices on a rail it does not list lost its plate to a fault fixed in this phase.

**Test** in `serialization.spec.ts`: save an assembly with a device on rail 1 and no `layout`; it is read, with its devices and 2 rails. Devices on rail 2 or beyond are still refused.

### A3. Blocked or full browser storage breaks the page

Two faults with one cause, using `localStorage` directly:

- With cookies blocked, just naming `localStorage` throws a `SecurityError`. The app does not start: **blank page** (reproduced in Chrome).
- With the storage full, `setItem` throws in the middle of `commit` (`assembly-store.ts:351`): the device is placed, but it stays in hand and nothing tells the user that their work is no longer saved.

**Change:** a new file, `src/app/workbench/browser-storage.ts`:

```ts
import { Injectable, InjectionToken, inject, signal } from '@angular/core';

/** Where the work is kept between visits: `localStorage` in the browser, a fake in tests. */
export type AssemblyStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** What a browser that blocks its storage is given: it reads nothing, and says so when written. */
const BLOCKED: AssemblyStorage = {
  getItem: () => null,
  setItem: () => {
    throw new Error('This browser does not let the page save.');
  },
};

/** With cookies blocked, just naming `localStorage` throws. */
function openStorage(): AssemblyStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return BLOCKED;
  }
}

export const ASSEMBLY_STORAGE = new InjectionToken<AssemblyStorage | null>('ASSEMBLY_STORAGE', {
  providedIn: 'root',
  factory: openStorage,
});

/**
 * Reads and writes what is kept in this browser. Saving can fail (storage blocked or full); then
 * the page goes on working, and `failed` tells the user to export the work.
 */
@Injectable({ providedIn: 'root' })
export class BrowserStorage {
  private readonly storage = inject(ASSEMBLY_STORAGE);
  private readonly lastFailed = signal(false);

  /** Whether the last thing written could not be saved. */
  readonly failed = this.lastFailed.asReadonly();

  read(key: string): string | null {
    return this.storage?.getItem(key) ?? null;
  }

  write(key: string, text: string): void {
    try {
      this.storage?.setItem(key, text);
      this.lastFailed.set(false);
    } catch {
      this.lastFailed.set(true);
    }
  }
}
```

- Take `ASSEMBLY_STORAGE` and `AssemblyStorage` out of `assembly-store.ts` and change their imports everywhere, specs included. Do not leave a re-export.
- `AssemblyStore`, `WorkOrderStore` and `BreakdownStore` inject `BrowserStorage` instead of the token, and use `read` and `write`.
- `workbench-page.html`, in the footer next to `powerProblems()`: if `failed()`, a `<p class="error">` with «No se puede guardar en este navegador: exporta el montaje antes de cerrar la página.» It has to be its own paragraph and not a notice of `NoticeBoard`, because the actions clear the notice right after saving.

**Tests:** with a storage whose `setItem` throws, placing a device leaves 2 devices, `placing()` is `null` and `failed()` is `true`; in `workbench-page.spec.ts`, the paragraph shows.

### A4. A save that cannot be read is overwritten

If the saved panel cannot be read, `restore()` (`assembly-store.ts:356`) says so and starts empty, and the first change overwrites the only copy.

**Change** in `assembly-store.ts`:

```ts
/** Where a saved assembly that could not be read is put aside, so the next change does not lose it. */
export const UNREADABLE_KEY = 'simulador-montaje/assembly-unreadable';
```

- In the `else` of `restore()`, before the notice: `this.storage.write(UNREADABLE_KEY, saved);`.
- A signal `unreadable` with what is under that key (`null` if it is missing or empty), and `forgetUnreadable()`, which writes `''` and sets it to `null`.
- In `file-actions.html`, only while `unreadable()` is not `null`, a menu button «Descargar el montaje que no se pudo leer». It downloads the text as `montaje-sin-leer.json` and then calls `forgetUnreadable()`.

**Tests:** with `{"version":999}` saved, placing a device leaves that text under `UNREADABLE_KEY`; the button shows only then.

### A5. Importing without asking, and files that fail to read

- «Importar» replaces the panel with no question, while «Vaciar panel» does ask. In `file-actions.ts`, once the file is chosen and if `store.empty()` is `false`, `confirm('¿Importar el montaje? Sustituye al que hay en el panel.')`. The same in `logo-editor.ts` if the program has blocks: `confirm('¿Importar el programa? Sustituye al que estás editando.')`.
- In `importJson` (`assembly-store.ts:303`), call `this.cancel()` before `commit`: today a wire half done survives, from a terminal that may no longer exist.
- `file.text()` and `file.arrayBuffer()` have no `catch` (`file-actions.ts:39` and `:56`, `logo-editor.ts:245`): if the file was moved or cannot be read, nothing happens. And the `<input>` is only emptied when all goes well, so the same file cannot be chosen again.

**Change:** `src/app/workbench/files.ts`, used by both components, which also removes their repeated code:

```ts
/** Offers a text as a file to download. */
export function downloadJson(page: Document, name: string, json: string): void;

/** The file chosen in an input, read; `null` if none was chosen. It empties the input, so the same file can be chosen again. */
export async function readChosen(input: HTMLInputElement): Promise<{ name: string; bytes: ArrayBuffer } | null>;
```

`readChosen` takes the file, sets `input.value = ''` and then reads. The JSON is decoded with `new TextDecoder().decode(bytes)`, the `.cad` with `windows-1252` as now. Who calls it catches the failure and says «No se ha podido leer el archivo.»: `NoticeBoard.error` in the workbench, `store.message` in the LOGO editor.

**Tests:** refusing the question leaves the panel as it was; a file whose `arrayBuffer` rejects gives the notice.

### A6. Leaving with an unsaved LOGO program

«Cerrar» warns of unsaved changes, but closing or reloading the tab does not. In `logo-editor.ts`, add `'(window:beforeunload)': 'onLeave($event)'` to the host: if `store.dirty()`, `event.preventDefault()`.

**Test:** a cancelable `beforeunload` ends with `defaultPrevented` only when there are changes.

### A7. An unexpected error says nothing

If something throws while drawing, as in A1, the panel stops responding with no explanation. New file `src/app/app-error-handler.ts`: a class that extends Angular's `ErrorHandler`, calls `super.handleError(error)` and then `NoticeBoard.error('Algo ha fallado. Exporta el montaje desde «Archivo» y recarga la página.')`. Provide it in `app.config.ts` with `{ provide: ErrorHandler, useClass: AppErrorHandler }`.

**Test:** after `handleError`, the notice is there and the error was still written to the console (spy on it so that it does not dirty the output).

---

## Phase B: what is measured is what there is

Branch `fase-b-estado`. The common cause of B1, B2 and B3: the stores that hang from the panel are not told when it changes.

### B1. The simulation is not solved again when the panel changes

`SimulationStore` only solves the circuit when it is operated. Reproduced:

- **The multimeter lies.** With the power off, measure continuity between two terminals: open. Run a wire between them: it still says open, because it reads the old nets. This is the most natural use of the multimeter in the exercises.
- **Devices are born used.** Ids are used again (`firstFree`, `assembly.ts:343`), and the state of each device is kept by id. Raise a breaker, delete it and place another: the new one comes up already raised. The same with a burnt lamp, and also after «Vaciar panel» or «Importar».

**Do not use `effect` or `linkedSignal`**: they run late, and would miss a device deleted and another one placed in a row. It has to be told on the spot.

**Change in the core**, `sim-state.ts` (export it also from `simulator.ts` and `index.ts`, next to `plugIn`):

```ts
/** The state without the devices that are no longer on the panel, so a new one starts untouched. */
export function pruneState(state: SimState, assembly: Assembly): SimState {
  const present = new Set(assembly.devices.map((device) => device.id));
  const kept = Object.entries(state.devices).filter(([id]) => present.has(id));
  return { ...state, devices: Object.fromEntries(kept) };
}
```

**Change in `AssemblyStore`:**

```ts
/** The same panel with something changed, or another panel: a file read, or everything cleared. */
export type AssemblyChange = 'edited' | 'replaced';
type ChangeListener = (next: Assembly, how: AssemblyChange) => void;

  /** Calls back right after each change to the assembly, before anything is drawn. */
  onChange(listener: ChangeListener): void {
    this.listeners.push(listener);
  }

  private commit(next: Assembly, how: AssemblyChange = 'edited'): void {
    this.state.set(next);
    this.storage.write(STORAGE_KEY, serializeAssembly(next));
    this.listeners.forEach((listener) => {
      listener(next, how);
    });
  }
```

`clearAll()` and `importJson()` commit with `'replaced'`; everything else is `'edited'`.

**Change in `SimulationStore`:**

```ts
  constructor() {
    this.assemblyStore.onChange((next, how) => {
      this.current = how === 'replaced' ? INITIAL_SIM : pruneState(this.current, next);
      this.refresh();
    });
  }

  /** Solves the circuit again and shows it whatever changed: the nets are not in `visibleKey`. */
  private refresh(): void {
    this.publishedKey = '';
    this.publish(simulate(this.assemblyStore.assembly(), this.current));
  }
```

`adjustDelay`, `adjustMode` and `loadProgram` no longer need to publish by themselves: they only call the assembly store (`loadProgram` still returns whether it was loaded). Solving takes 0.3 ms at most, so doing it on every change is fine.

**Tests:** the multimeter case in `multimeter-store.spec.ts` (open, wire, closed); the breaker case in `simulation-store.spec.ts`, deleting and with `clearAll()`; `pruneState` in the core.

### B2. The hidden fault comes back in the new wire

In fault mode, take the broken wire away and run a new one: it gets the same id, and is broken again. In a real panel that is the repair. Also, after importing another panel, any wire with that id inherits the fault.

**Change** in `breakdown-store.ts`: `session` is now just `this.saved.asReadonly()`, and the hunt ends for good as soon as its wire or device goes:

```ts
const REMOVED = 'La avería estaba en lo que acabas de quitar: ya no está en el panel.';

  constructor() {
    const saved = parseBreakdownSession(this.storage.read(BREAKDOWN_KEY) ?? '');
    if (saved !== null && breakdownApplies(this.assemblies.assembly(), saved.breakdown)) {
      this.keep(saved);
    }
    this.assemblies.onChange((next, how) => {
      const session = this.saved();
      if (session === null) {
        return;
      }
      if (how === 'replaced') {
        this.keep(null);
      } else if (!breakdownApplies(next, session.breakdown)) {
        this.keep(null);
        this.board.info(REMOVED);
      }
    });
  }
```

`BreakdownStore` injects `SimulationStore`, so its listener runs after the simulation's. Keep it that way.

**Test:** hide a fault in the only wire, delete it: no session, and the notice. Run the wire again: no session, and `state.breakdowns` is empty.

### B3. The probes stay on devices that are gone

In `multimeter-store.ts`, the probes keep a terminal by id, so they jump to the next device that takes that id:

```ts
  constructor() {
    this.assemblies.onChange(() => {
      const { red, black } = this.probes();
      this.probes.set({ red: this.stillThere(red), black: this.stillThere(black) });
    });
  }

  /** The terminal a probe touches, if its device is still on the panel. */
  private stillThere(ref: TerminalRef | null): TerminalRef | null {
    const { devices } = this.assemblies.assembly();
    return devices.some((device) => device.id === ref?.device) ? ref : null;
  }
```

**Test:** with both probes set, delete one of the devices: `reading()` is `null`.

### B4. Hidden faults that cannot be noticed

`breakdownCandidates` (`src/core/breakdowns.ts:64`) promises "every fault that would show on this panel", but it offers wires with another path in parallel. Cutting one changes nothing, and the user hunts for something that cannot be found by watching the circuit.

```ts
    .filter((wire) => !hasOtherPath(assembly, wire))

/** Whether the two ends of a wire stay joined without it, by other wires, jumpers or devices. */
function hasOtherPath(assembly: Assembly, wire: Wire): boolean {
  const wires = assembly.wires.filter((other) => other !== wire);
  const graph = buildNets({ ...assembly, wires }, (device) => deviceDef(device.type).bridges ?? []);
  return sameNet(graph, wire.from, wire.to);
}
```

**Test:** `circuit([], ['Q1:2', 'V1:L'], ['Q1:2', 'V1:L'])` has 6 wires, of which w3, w5 and w6 run from Q1:2 to V1:L; the wires offered are only `w1`, `w2` and `w4`.

---

## Phase C: the simulation and the checker

Branch `fase-c-simulacion`. All in the core but C4.

### C1. Shorts under two breakers cut the classroom supply

With two breakers, each with a short of its own, the simulator says the short is before both of them and cuts the supply. In reality each breaker trips. The cause: `simulate` (`src/core/simulator.ts:84`) looks for **one** breaker whose opening clears everything.

The rule: if one breaker clears it, that one trips, as now. If not, but opening them all does, each breaker with a short of its own trips. If not even that, the short is before them all and the supply is cut.

**Change:** in `simulate`, `breakers` becomes the list of ids (`.map((device) => device.id)`), and the `if (fault !== undefined)` block becomes:

```ts
      const tripping = trippingBreakers(assembly, current, breakers);
      if (tripping.length === 0) {
        return cutSupply(assembly, current, events);
      }
      const opened = openBreakers(assembly, current, tripping, fault);
      current = opened.state;
      events.push(...opened.events);
      continue;
```

```ts
/**
 * The breakers a fault trips: the first one whose opening clears everything or, with a short under
 * several of them, each one that has a short of its own. None if the short is before them all.
 */
function trippingBreakers(
  assembly: Assembly,
  state: SimState,
  breakers: readonly string[],
): readonly string[] {
  const one = breakers.find((id) => clears(assembly, trip(state, id)));
  if (one !== undefined) {
    return [one];
  }
  if (!clears(assembly, breakers.reduce(trip, state))) {
    return [];
  }
  return breakers.filter((id) => {
    const others = breakers.filter((other) => other !== id);
    return !clears(assembly, others.reduce(trip, state));
  });
}

/** Opens the breakers a fault trips, and tells of each one with where the short is. */
function openBreakers(
  assembly: Assembly,
  state: SimState,
  tripping: readonly string[],
  fault: Fault,
): { readonly state: SimState; readonly events: readonly SimEvent[] } {
  const opened = tripping.reduce(trip, state);
  const terminals = beyondBreaker(assembly, opened, fault.terminals);
  const between = fault.potentials;
  const events = tripping.map((device): SimEvent => ({
    kind: 'tripped',
    device,
    between,
    terminals,
  }));
  return { state: opened, events };
}
```

**Tests** in `simulator.spec.ts`. `powered()` from `test-circuits.ts` already raises Q1, so only Q2 is pressed:

1. Q2 on `feed:L` and `feed:N`, plus `['Q1:2', 'Q1:4']` and `['Q2:2', 'Q2:4']`: `supplyCut` is `false`, and Q1 and Q2 both trip.
2. The short only under Q2: only Q2 trips.
3. `['feed:L', 'feed:N']`: `supplyCut` is `true`.

### C2. Checking freezes the page with long delays

The behaviour test simulates each wait in steps of 0.25 s, and the waits last as long as the longest timer. A panel with a spare timer set to 600 s takes 2 s to check on a fast desktop, several times that on a phone, and in guided mode it happens **on every change**. A LOGO time can be 99:59 h: the page hangs.

**Change** in `run` (`src/core/checker/behaviour.ts:94`):

```ts
/** The most steps in one wait: a longer wait takes longer steps, so checking stays quick. */
const MAX_TICKS = 60;

      const tickS = Math.max(TICK_S, step.seconds / MAX_TICKS);
      for (let tick = 1; tick * tickS <= step.seconds + 1e-9 && failure === null; tick++) {
        expected.wait(tickS);
        actual.wait(tickS);
        failure = compare(tick * tickS);
      }
```

Waits up to 15 s, which cover the class exercises, stay exactly the same. A wrong delay is found apart, by the `wrong-delay` issue, so nothing is lost. Measured with 600 s: from 2,070 ms to 67 ms.

**Test:** a start-stop panel (`startStopPanel()` in `test-check.ts`) with a spare timer set to 600 s gets the same verdict as with 3 s. Time cannot be measured in the core specs (ESLint forbids the clock), so put the length of a step in a small exported function, `tickFor(seconds)`, and test it: 3 s and 15 s give 0.25 s, and 600 s gives 10 s.

### C3. The behaviour test leaves inputs out of the pairs

`testSteps` (`src/core/checker/steps.ts:50`) takes the first 30 pairs. With 8 inputs there are 56, and the last three inputs are never pressed first. Take them evenly:

```ts
/** At most `count` items, taken evenly from the whole list. */
function spread<T>(items: readonly T[], count: number): T[] {
  const step = items.length / count;
  return step <= 1
    ? [...items]
    : items.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));
}
```

`spread(…, MAX_PAIRS)` takes the place of `.slice(0, MAX_PAIRS)`.

**Test:** with 8 momentary inputs and no delays, all 8 are pressed first in some pair, and there are still 30 pairs.

### C4. At ×10 short pulses are lost

At ×10 each frame advances 0.17 s in one go, and after a hiccup up to 2.5 s. A pulse shorter than that is not seen. Measured with a LOGO pulse generator of 0.1 s on and 0.1 s off, and a counter, for 20 s: it counts 100 in steps of 0.05 s, **21 in steps of 0.167 s** and 4 in steps of 2.5 s.

**Change** in `simulation-store.ts`:

```ts
/** The longest step of simulated time: a LOGO pulse shorter than this would be missed. */
const MAX_STEP_S = 0.05;

  advanceBy(seconds: number): void {
    const steps = Math.max(1, Math.ceil(seconds / MAX_STEP_S));
    for (let step = 0; step < steps; step++) {
      this.publish(advance(this.assemblyStore.assembly(), this.current, seconds / steps));
    }
  }
```

- Many small steps add up to a hair less than the delay (60 × 0.05 = 2.9999999999999973), and the timer would switch one step late. In `src/core/catalog/timer-relay.ts`, `const ROUNDING_S = 1e-9;` and compare with `delayS - ROUNDING_S` in both places of `timerSwitched`.
- The same loop in the `step` of `startClock` in `logo-test-bench.ts`, but **not** in its `tick()`: the buttons that skip an hour ahead use it, and that would be 72,000 steps.

**Test:** the generator and counter above in a LOGO on the panel: after `advanceBy(1.9)` it has counted 10.

### C5. LOGO programs are read without checking their values

`parseProgram` (`src/core/logo/program-io.ts`) only checks that the parameters are numbers. It accepts a delay of −5, an input number 99, a missing parameter, or a clock of 1e300, which makes `dateOf` loop until the page hangs (3e15 already takes 2.7 s). It is reached from a file that is imported and from the saved panel.

The decision: **repair, do not refuse**. If a value is refused, the user loses the whole panel; so a missing or impossible value takes the block's default, and an unknown one is dropped.

```ts
/**
 * The parameters the block has, each with its saved value or, if that is missing or one the LOGO
 * does not take, its default; anything else is left out.
 */
function readParams(kind: BlockKind, saved: Readonly<Record<string, number>>): Block['params'] {
  return Object.fromEntries(
    Object.entries(BLOCK_SPECS[kind].params).map(([key, usual]) => {
      const value = saved[key];
      return [key, value !== undefined && inRange(kind, key, value) ? value : usual];
    }),
  );
}
```

- Use it in `parseBlock` (`params: readParams(kind, params)`), and export `inRange` from `logo/edit.ts`.
- In `logo/calendar.ts`: `export const LAST_CLOCK_S = clockAt(20_991_231, 24 * MINUTES - 1);`, and `isClock` asks for `value >= 0 && value <= LAST_CLOCK_S`.

**Tests** with an `on-delay` block: `{ delayS: 7 }` stays; `{}` gives `{ delayS: 3 }`; `{ delayS: -1, other: 4 }` gives `{ delayS: 3 }`; `clockS: 1e300` gives `null`.

### C6. A saved jumper can join things that are not terminal blocks

`checkReferences` (`src/core/serialization.ts:308`) only looks at whether the devices exist, and `buildNets` then joins their terminal `1`, whatever it is.

```ts
  const jumpersOk = assembly.jumpers.every((jumper) =>
    [jumper.from, jumper.to].every((id) => devices.get(id)?.type === 'terminal-block'),
  );
```

The simulator never made such a file, so refusing it loses nobody's work.

**Test:** a jumper between a relay and the power supply is refused with `dangling-reference`.

---

## Phase D: handling, above all with a finger

Branch `fase-d-manejo`. jsdom does not know about real gestures, so after the tests try each task in a browser: mouse, and the touch emulation of the developer tools at 390 × 844. If you cannot, say in the report which ones were not tried.

### D1. Delete in the timer's drop-down deletes the timer

`onKey` (`workbench-page.ts:152`) only leaves out `HTMLInputElement`. With a timer selected and the focus on its «Función» drop-down, Delete takes the timer off the panel with its wires. Do as the LOGO editor does:

```ts
    const target = event.target;
    const typing = target instanceof Element && target.matches('input, select, textarea');
    if (typing || this.logoEditor.isOpen()) {
      return;
    }
```

**Test:** a `keydown` of Delete from the `<select>` leaves the timer in place.

### D2. A cancelled gesture is taken as finished

When the system takes the finger away (a call, a gesture from the edge), the browser sends `pointercancel`, and what was being dragged should go back.

- `plate.ts:24`: `pointercancel` calls `onPointerUp()`, which leaves the rail where it was. Give it its own `onPointerCancel()`: `dragging = false` and `editor.cancel()`.
- `logo-editor.ts`: the same, with its own `onPointerCancel(event)`: `canvas.liftFinger(event)`, `canvas.endPan()` and `drag.set(null)`, without moving the block.

**Tests:** after `pointerdown`, `pointermove` and `pointercancel`, the rail and the block are where they were.

### D3. Moving a wire by hand saves on every move

Each `pointermove` over a handle emits `bendsChange` (`route-handles.ts:81`), and the panel makes it a change of the assembly: the whole panel is written to `localStorage` (30 moves, 30 writes, counted in Chrome) and, in guided mode, checked again. Now with B1 it would also solve the circuit. Devices and rails already do it well: a preview while dragging, and one change on letting go.

- `RouteHandlesComponent`: a second output, `bendsPreview = output<Point[] | null>()`. The `Drag` also keeps `last: Point[] | null`. `move` works out the bends, notes them in `last` and emits `bendsPreview`. `end` emits `bendsChange` with `last` if there is one, and then `bendsPreview` with `null`. A new `cancel`, on `(pointercancel)`, emits only `bendsPreview` with `null`.
- Take away `pointOf` from this file and use `toPlate` from `panel/view.ts`, which does the same.
- `PanelComponent`: `routeDraft = signal<{ id: string; bends: readonly Point[] } | null>(null)`, which `shown` applies with `setRoute` and `keepOnPlate`. When a pinch starts (`onFingerDown`), it goes back to `null`, as is done with the other gestures. `route()` stays as it is.

Bear in mind that `shown` is where devices being dragged are also applied, and that its function must not go over 40 lines or a complexity of 10: put the draft in its own `computed`.

**Tests:** three moves and a `pointerup` write to the storage once; with `pointercancel`, never, and the route is the one before.

### D4. Wire bends are too small for a finger

On a phone the circle of a bend measures 5.5 px across and the stretch, 5 px. A finger needs about 24.

- In `route-handles.ts`, before each `.bend`, a second circle with the same centre, radius and events, class `bend-reach`; the visible one goes to `pointer-events: none`.
- In `route-handles.scss`, the width of the invisible part is in screen pixels, so that it does not depend on the zoom:

```scss
.bend-reach {
  fill: transparent;
  stroke: transparent;
  stroke-width: 8px;
  vector-effect: non-scaling-stroke;
  cursor: move;
}

@media (pointer: coarse) {
  .stretch,
  .bend-reach {
    stroke-width: 24px;
    vector-effect: non-scaling-stroke;
  }
}
```

A double tap to add or remove a bend works in Chrome for Android. Whether it does on an iPhone is not known: ask the owner to try it, and do not add buttons for it before knowing.

### D5. Zooming with a touchpad jumps to the limit

Each `wheel` event zooms one whole step whatever its size (`plate-view.ts:56`, `canvas-view.ts:118`). A mouse sends one per notch, but a touchpad sends dozens of small ones: 12 events of 4 px take the view from 840 mm to the limit of 80 mm.

In `panel/view.ts`:

```ts
/** What a notch of a mouse wheel moves, in pixels, and how many pixels a line is. */
const NOTCH_PX = 100;
const LINE_PX = 33;
/** Pinching a touchpad comes as a wheel with Ctrl and very small moves. */
const PINCH_GAIN = 4;

/** How many zoom steps out a wheel event asks for: 1 for a notch of a mouse, a fraction for a touchpad. */
export function wheelSteps(event: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const pixels = event.deltaMode === 1 ? event.deltaY * LINE_PX : event.deltaY;
  const gain = event.ctrlKey ? PINCH_GAIN : 1;
  return Math.max(-1, Math.min(1, (pixels * gain) / NOTCH_PX));
}
```

- `PlateView.wheel`: `this.zoom(ZOOM_STEP ** wheelSteps(event), point)`.
- `CanvasView.wheel`: `this.zoomBy(-wheelSteps(event), …)`.

**Tests:** a `deltaY` of 100 gives 1, of −100 gives −1, of −4 gives −0.04, of 3 lines gives 0.99 and of 500 gives 1.

### D6. The panel does not adapt when the phone is turned

The view is only worked out once (`PlateView.start`). When the phone is turned, the panel stays small with empty bands: the `viewBox` does not change, although reloading in that position gives one that fills the screen.

The rule: keep the scale and the centre, and show more or less of the plate. That way nothing jumps when the browser's bar hides either.

In `panel/view.ts`, pure and with tests (`Size` is a new type there, `{ readonly width: number; readonly height: number }`):

```ts
/** The view after its area on screen changes size: the same scale and the same centre. */
export function resized(box: Box, from: Size, to: Size): Box {
  const mmPerPx = Math.max(box.width / from.width, box.height / from.height);
  const [width, height] = [to.width * mmPerPx, to.height * mmPerPx];
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}
```

- `PlateView` notes the size of the area in `start()`, and a new `resize(size)` applies it. With a size of 0 it does nothing **and does not note it**: that is the panel hidden behind the schematic on a phone. If it had no size yet, it does what `start` does.
- `PanelComponent`, in `afterNextRender`: a `ResizeObserver` on the svg that calls `view.resize`, disconnected through `DestroyRef`. jsdom has no `ResizeObserver`: if `typeof ResizeObserver === 'undefined'`, skip it.

**Tests** of `resized`: from 390 × 580 to 844 × 260 the scale and the centre are the same; there and back gives the first box.

### D7. The LOGO editor does not take the focus

It says `role="dialog" aria-modal="true"`, but on opening the focus stays on the button behind it, Tab walks through the panel underneath, and Escape does not close it.

- In `logo-editor.html`, change the `<section class="editor" role="dialog" aria-modal="true">` for a `<dialog class="editor">`, opened with `showModal()` in `afterNextRender`. The browser then keeps the focus inside, blocks what is behind and gives the focus back on closing. In `logo-editor.scss` undo what the browser puts on a `<dialog>`: `border: 0`, `padding: 0`, `margin: 0`, `max-width: none`, `max-height: none`, and its colour.
- If `showModal` does not exist (jsdom), set the `open` attribute.
- `(cancel)`, which is Escape: always `preventDefault()`. If something is selected or a join is half done, `clearSelection()`; if not, `close()`, which already asks when there are unsaved changes. Take Escape out of `onKey`.
- Before finishing, check that the bottom bar, the unfolded palette and the canvas look as before at 1440 × 900, 390 × 844 and 844 × 390.

**Tests:** Escape with a block selected deselects it and does not close; a second one closes; with unsaved changes, it asks.

### D8. Keyboard: Enter and Space

An element with `role="button"` has to answer to both keys. In the SVG, the terminals, wires, jumpers, rails, ducts, slots, selectors and LOGO blocks and pins only take Enter.

Add `(keydown.space)` next to each `(keydown.enter)`, with the same action and `preventDefault()` so that the page does not scroll. Do not touch the momentary buttons: they already work with Space held down, which is right for them.

**Test:** one per kind of element, with Space.

---

## Phase E: less weight and less repeated code

Branch `fase-e-limpieza`. Nothing here changes what the user sees.

### E1. Remove the router and the forms package

There is a single page, and the router takes 70 kB for it. `@angular/forms` is not used anywhere. Tested: the initial download goes from 490.7 kB to 403.0 kB (133 kB to 112 kB compressed), well under the 500 kB warning.

- `app.config.ts`: no `provideRouter`. `app.routes.ts`: delete it.
- `app.ts` imports `WorkbenchPage` instead of `RouterOutlet`; `app.html` has `<app-workbench-page />` inside `<main>`. Adapt `app.spec.ts` and the CSS if any rule names `router-outlet`.
- The page's title is already in `index.html`.
- `npm uninstall @angular/router @angular/forms`. If npm complains of a missing peer dependency, leave that package and say so. Do not touch `rxjs`: Angular asks for it.

### E2. Split `device.html` and the LOGO editor

`device.html` has 565 lines and `device.scss` weighs 4.69 kB; `logo-editor.scss`, 5.04 kB. The budget warns at 4 kB. **Do not raise the budget**: the warning is right. One commit for each part:

1. `g[app-logo-face]`, with what the LOGO's `ng-template` draws (screen, inputs and outputs, keys), `screenLines`, `LOGO_KEYS` and the `.logo-*` and `.key` styles. On the way, two fixes: a word longer than 17 letters is cut and loses its end, so go on in the next line; and the lists of `false` are made from `IO_COUNT` instead of written by hand.
2. `g[app-timer-face]`, with `timerFace`, `DIAL` and the `.dial*` styles.
3. `g[app-push-button]`, with an input for the colour, for the four copies of the same button: the green and the red NP9, and the start and stop of the station.
4. `app-logo-palette`, with the search, the groups of blocks and the `.palette` styles.

Be careful with this:

- `panel.ts` finds out what is under the finger by class: `.momentary`, `.actuator`, `.terminal`, `.slot`, `.jumper`, `.wire`, `.function-switch`. Those classes have to stay on the same elements, or the gestures break.
- Styles are private to each component. What two of them use goes in a partial with `@use`, not copied.
- The new components follow the rule of the attribute selector and the `svg:` prefix.

Before and after, take a picture of the panel with one device of each kind, with the power on and off, and compare them.

### E3. Repeated code

- `src/core/json.ts` with `Fields`, `isFields`, `isNumber` and `parseJson` (`undefined` if it is not JSON). It takes the place of the copies in `serialization.ts`, `plate-io.ts`, `breakdowns.ts`, `logo/program-io.ts`, `progress.ts` and `work-order.ts`. The one in `breakdowns.ts` accepts lists; the common one does not, which is right for all of them.
- `CLOCKED` is the same in `logo-test.ts:7` and `logo-params.ts:43`: once, in `logo-texts.ts`.
- `MAX_FRAME_S` is the same in `simulation-store.ts` and `logo-test-bench.ts`: once, in `frame-scheduler.ts`, together with the `MAX_STEP_S` of C4.
- `TAP_TOLERANCE_PX` is 10 in `panel.ts` and 5 in `plate.ts`, with the same name. With a finger, a tap on a rail that moves 7 px is lost. Put a function `tapTolerance(event)` in `gestures.ts` (10 px with a finger, 5 with the mouse) and use it in both. For `plate.ts` note the `pointerType` on pressing.

### E4. Exports nobody uses

59 of the 219 names exported by `src/core/index.ts` are not used by the app or the tools. Take out those that nobody outside the core uses, but leave the types that appear in the signature of something still exported. If `resetSimulation` is only used by its own spec, delete both. Add no new tool to find them: search with `grep`.

### E5. Description of the page

In `src/index.html`:

```html
<meta
  name="description"
  content="Simulador de montaje de cuadros eléctricos: coloca las piezas en el carril DIN, cablea borne a borne, da tensión y corrige tu montaje con el esquema."
/>
<meta property="og:title" content="Simulador de montaje de paneles" />
<meta property="og:description" content="Coloca, cablea, da tensión y corrige un cuadro eléctrico en el navegador." />
<meta property="og:type" content="website" />
<meta property="og:locale" content="es_ES" />
```

---

## F: what the owner has to decide or bring

Do not start any of this without their yes.

| What | Why it needs the owner |
|---|---|
| Undo and redo | It is a new feature, and the one that would help most: today a device deleted by mistake takes its wires with it. It is cheap, because each change already makes a new assembly: a list of the last 100 in `AssemblyStore`, two buttons and Ctrl+Z / Ctrl+Shift+Z, not allowed with the power on. It has to come after B1 |
| Joining 0 V to earth trips the breaker | On many real panels the 0 V is earthed on purpose. Which one is right depends on what the course teaches. The same with N to earth, which on a real installation trips the residual-current device |
| Browser tests with real gestures | They would have caught A1, D1 and D5. The usual tool, Playwright, is a new dependency |
| CADe_SIMU symbols 3010, 2006, 8 and 8008 | The reader does not know them and refuses the schematics that use them. Someone has to say what each one is, on screen |
| Selectors and limit switch in a `.cad` | It needs a schematic that has them |
| Terminal numbering, the LOGO's model, the plate's measurements | Photos of the real devices; see "Still to verify on the real panel" in the README |
| Two tabs open at once | The last one to change wins and overwrites the other. It is not worth it unless it happens to someone |
