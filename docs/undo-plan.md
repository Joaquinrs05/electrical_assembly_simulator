# Undo and redo

Written for the agent that implements it, who has not seen the analysis behind it. The code was read at `main` = `2dd820c`. It is phase G of the [improvement plan](improvement-plan.md), which is finished.

All of it was tried on a copy of the repo: the new tests failed before and passed after, the existing ones passed, types and lint too, and it was used in Chrome with the mouse, the keyboard and a finger. **Copy the code as it is.** The decisions are taken; if something does not fit what you find, stop and tell the owner instead of designing another way.

## How to work

1. Read [CLAUDE.md](../CLAUDE.md) first. Its rules win over this plan.
2. One branch, `fase-g-deshacer`, from `plan-deshacer` (this plan has no PR of its own and reaches `main` with the phase), and one PR. There is no `gh` in this machine: push, and give the owner `https://github.com/Joaquinrs05/electrical_assembly_simulator/pull/new/fase-g-deshacer` with a description ready to paste.
3. Each task is one commit: write its tests, **see them fail**, make the change, `npm run verify` green, tick the task below, commit.
4. `assembly-store.ts` and `panel.ts` are one and four lines away from ESLint's limit of 300. That is why the history has a store of its own and the buttons are in the page. Do not raise the limit.
5. With the laptop on battery, the first test of `keyboard-space.spec.ts`, `logo-editor.spec.ts` or `workbench-keys.spec.ts` can go over Vitest's 5 s. It happens on `main` too. Run that file alone with `npx ng test --watch=false --include=<file>`; if it passes, it is the laptop, not your change. Do not touch the timeout: tell the owner.

| | Task | Commit |
|---|---|---|
| ☑ | **G1** A wire let go of half way is drawn where it is not | `fix(app): put a wire back when it is let go of half way` |
| ☑ | **G2** The history, in the core | `feat(core): keep a history of steps to undo and redo` |
| ☑ | **G3** The store that undoes and redoes | `feat(app): undo and redo changes to the panel` |
| ☑ | **G4** Keys and buttons | `feat(app): undo with Ctrl+Z or the arrows on the panel` |
| ☐ | **G5** README | `docs: describe undo and redo` |

## What is decided

| Question | Answer |
|---|---|
| What is a step | Each change saved to the panel: placing, moving, wiring, deleting, bending a wire, rails and ducts, the plate's size, labels, a timer's dials, a program loaded into a LOGO, importing and clearing |
| What is not | A change that changes nothing (a device dropped where it was), selecting, the zoom, levers and buttons, the multimeter, the work order |
| How many | The last 100, only while the page is open. They are not saved: after a reload there is nothing to undo |
| With the power on | Not allowed, like any other change to the panel: the keys say why and the buttons are off. What is changed with the power on (a label, a dial, a LOGO program) is a step, and can be undone once it is off |
| A wire half done, or a device in hand | The first undo only lets go of it |
| What is selected after | Nothing. A rail or a duct is selected by its number, which could be another one by then |
| A device that comes back | It comes back untouched: lever down, nothing burnt |
| Importing and clearing | One step each. The circuit starts from scratch when they are undone, as when they are done: the ids of one panel's devices are also used by the other's |
| A hidden fault whose wire was deleted | The hunt ended, and undoing does not bring it back |
| The questions before importing and clearing | They stay, because a reload forgets the history |
| The LOGO editor | Out of this phase: inside it Ctrl+Z does nothing. Loading its program into the LOGO is one step of the panel |
| Messages | None. What comes back or goes is in sight |

---

## G1. A wire let go of half way is drawn where it is not

**Seen in Chrome.** Bend a wire with the mouse and press Escape without letting go: the wire stays drawn where the pointer left it, although it is not saved there. Escape deselects the wire, its handles go, and nobody tells the panel that the drag is over. Undoing deselects too, so it has to be right first.

In `src/app/workbench/panel/panel.ts`, letting go of the pointer always ends the draft:

```diff
@@
     const gesture = this.gesture();
     this.gesture.set(null);
+    this.routeDraft.set(null);
     if (this.finishBinDrag(event)) {
       return;
@@
     this.view.liftFinger(event);
     this.gesture.set(null);
+    this.routeDraft.set(null);
     if (this.store.placingFrom() !== null) {
       this.store.cancel();
```

The handles hear `pointerup` before the window does, so a normal drag is already saved by then. Leave `onFingerDown` as it is.

Test, in `panel-route.spec.ts`, next to the one about a cancelled gesture:

```ts
  it('puts the wire back when it is let go of half way, as with Escape', async () => {
    const view = await render();
    await dragThrice(view);
    view.store.select(null);
    await view.refresh();
    pointer(window, 'pointerup', 320, 230);
    view.store.select({ kind: 'wire', id: 'w1' });
    await view.refresh();
    expect(view.writes()).toBe(0);
    expect(view.drawn().map((item) => item.getAttribute('cx'))).not.toContain('320');
  });
```

## G2. The history, in the core

New file `src/core/history.ts`:

```ts
/** Steps that can be undone and done again, oldest first. */
export interface History<Step> {
  readonly steps: readonly Step[];
  /** How many of them are done. The ones after were undone, and can be done again. */
  readonly done: number;
}

/** The most steps kept: a longer history forgets the oldest. */
export const MAX_STEPS = 100;

export const NO_HISTORY: History<never> = { steps: [], done: 0 };

/** Adds a step. What had been undone is forgotten: it does not follow from the new step. */
export function record<Step>({ steps, done }: History<Step>, step: Step): History<Step> {
  const kept = [...steps.slice(0, done), step].slice(-MAX_STEPS);
  return { steps: kept, done: kept.length };
}

/** The step that undoing takes back, if there is one. */
export function stepToUndo<Step>({ steps, done }: History<Step>): Step | undefined {
  return done === 0 ? undefined : steps[done - 1];
}

/** The step that redoing does again, if there is one. */
export function stepToRedo<Step>({ steps, done }: History<Step>): Step | undefined {
  return steps[done];
}

/** The history with its last step undone. */
export function undone<Step>({ steps, done }: History<Step>): History<Step> {
  return { steps, done: Math.max(0, done - 1) };
}

/** The history with the step that was undone last done again. */
export function redone<Step>({ steps, done }: History<Step>): History<Step> {
  return { steps, done: Math.min(steps.length, done + 1) };
}
```

Export from `src/core/index.ts` all but `MAX_STEPS`, which only its spec uses.

Tests, in `src/core/history.spec.ts` (core specs import `describe`, `expect` and `it` from `vitest`):

- at the start there is nothing to undo or redo, and `undone` and `redone` leave it as it is;
- with steps 1, 2 and 3 undone twice, the step to undo is 1 and the one to redo is 2; redone once, it is 3;
- recording 3 after undoing 2 leaves the steps 1 and 3, and nothing to redo;
- with `MAX_STEPS + 5` steps, `MAX_STEPS` are left and the first five are gone;
- with fast-check: undoing and redoing as many times gives the same history.

## G3. The store that undoes and redoes

`AssemblyStore` needs one public way of putting a whole panel in place. Clearing and importing already do that, so they share it. `lock()` now uses `cancel()`, which does the same and leaves room for the new method:

```diff
@@
   /** Stops every change to the assembly, explaining why when the user tries one. */
   lock(reason: string): void {
+    this.cancel();
     this.lockReason.set(reason);
-    this.placingType.set(null);
-    this.placingDragFrom.set(null);
-    this.pendingPick.set(null);
   }

@@
   /** Empties the panel, all but the mains feed. */
   clearAll(): void {
+    this.replaceWith(NEW_PANEL);
+  }
+
+  /**
+   * Puts another panel in place of this one, with nothing selected, in hand or half done. Returns
+   * whether it could.
+   */
+  replaceWith(next: Assembly, how: AssemblyChange = 'replaced'): boolean {
     if (!this.editable()) {
-      return;
+      return false;
     }
-    this.commit(NEW_PANEL, 'replaced');
-    this.selected.set(null);
     this.cancel();
+    this.selected.set(null);
+    this.commit(next, how);
+    return true;
   }

@@
       return;
     }
-    this.cancel();
-    this.commit(withFeed(result.value), 'replaced');
-    this.selected.set(null);
+    this.replaceWith(withFeed(result.value));
     this.board.info('Montaje importado.');
   }
```

`cancel()` goes before `commit()` on purpose: it clears the message, and the fault mode may put one of its own while the change is told.

New file `src/app/workbench/history/history-store.ts`:

```ts
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  NO_HISTORY,
  record,
  redone,
  serializeAssembly,
  stepToRedo,
  stepToUndo,
  undone,
  type Assembly,
  type History,
} from '../../../core';
import type { AssemblyChange } from '../assembly-changes';
import { AssemblyStore } from '../assembly-store';

/** One change to the panel, with what it takes to go through it either way. */
interface Step {
  readonly before: Assembly;
  readonly after: Assembly;
  readonly how: AssemblyChange;
}

/**
 * Undo and redo. Each change to the panel is a step, for as long as the page is open. Going back
 * is a change like any other, so it is saved and the circuit is solved again; and a step that put
 * another panel in place is undone as one, so its devices inherit no state from the others.
 */
@Injectable({ providedIn: 'root' })
export class HistoryStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly history = signal<History<Step>>(NO_HISTORY);
  /** The panel as the last change left it. */
  private current = this.assemblies.assembly();
  /** Whether the change under way is one of its own, which is not a new step. */
  private travelling = false;

  readonly canUndo = computed(
    () => !this.assemblies.locked() && stepToUndo(this.history()) !== undefined,
  );
  readonly canRedo = computed(
    () => !this.assemblies.locked() && stepToRedo(this.history()) !== undefined,
  );

  constructor() {
    this.assemblies.onChange((after, how) => {
      const before = this.current;
      this.current = after;
      // Dropping a device where it was is a change that changes nothing.
      if (!this.travelling && serializeAssembly(before) !== serializeAssembly(after)) {
        this.history.update((history) => record(history, { before, after, how }));
      }
    });
  }

  /** Takes the last change back; with a wire half done or a device in hand, just lets go of it. */
  undo(): void {
    if (this.assemblies.placing() !== null || this.assemblies.pending() !== null) {
      this.assemblies.cancel();
      return;
    }
    const step = stepToUndo(this.history());
    if (step !== undefined && this.travel(step.before, step.how)) {
      this.history.update(undone);
    }
  }

  /** Does the last change undone again. */
  redo(): void {
    const step = stepToRedo(this.history());
    if (step !== undefined && this.travel(step.after, step.how)) {
      this.history.update(redone);
    }
  }

  /** Puts the panel of another moment in place. Returns whether it could: not with the power on. */
  private travel(to: Assembly, how: AssemblyChange): boolean {
    this.travelling = true;
    try {
      return this.assemblies.replaceWith(to, how);
    } finally {
      this.travelling = false;
    }
  }
}
```

And in `src/app/workbench/panel/layout-editor.ts`, before `addRail()`. A rail or duct being dragged starts from the panel as it was when it was taken, so letting go of it after undoing would bring back what was undone (the same happened with Delete):

```diff
@@
   readonly dragging = computed(() => this.drag()?.handle ?? null);

+  constructor() {
+    // A drag starts from the panel as it was: after any other change, it would bring that back.
+    this.store.onChange(() => {
+      this.cancel();
+    });
+  }
+
   /** Adds a rail where there is room, and selects it. */
   addRail(): void {
```

Why it is like this:

- It learns of the changes with `onChange`, as the simulation and the fault mode do, and keeps the panel before each one. `AssemblyStore` does not know that it exists.
- It hands back the same object that was there before, not a copy. So a check made with «Corregir» is good again when the change after it is undone: `WorkOrderStore.stale` compares objects.
- `how` travels with the step. Undoing an import as `'edited'` would let the devices of one panel inherit the levers of the other's.

Tests, in `history-store.spec.ts`, with a breaker (`d1`), a green push button (`d2`) and a wire (`w1`) between them, placed after injecting `HistoryStore`:

- deleting `d2` takes its wire with it; undoing gives back the very same assembly (`toBe`) and saves it; redoing deletes them again;
- undoing three times leaves only the feed, with `canUndo()` false; once more does nothing; redoing three times gives the very same panel as at the start, with `canRedo()` false;
- a new change after undoing leaves nothing to redo;
- after moving `d2` to where it was, undoing takes the wire away, not the move;
- after undoing, nothing is selected;
- with the first end of a second wire picked, undoing lets go of it and keeps `w1`;
- with the power on, `canUndo()` is false and `undo()` changes nothing and leaves an error message; with it off, `canUndo()` is true again;
- a label changed with the power on is undone once it is off;
- with the lever of `d1` up, deleting `d1` and undoing leaves its lever down;
- undoing `clearAll()` brings everything back;
- with a rail taken and moved with `LayoutEditor` (`start`, `move`), undoing and then `end()` leaves the panel as undone;
- with a fault started (`start(1)`), deleting `w1`, `d1` and `d2` and undoing it all brings back the wire, but `session()` is still `null`;
- undoing an import:

```ts
  it('undoes an import as another panel, whose devices inherit nothing', () => {
    const { store, simulation, history } = setup();
    const mine = store.assembly();
    store.importJson(store.exportJson().replace('"Q1"', '"Q7"'));
    simulation.operate('d1', 'lever', 'press');
    history.undo();
    expect(store.assembly()).toBe(mine);
    expect(simulation.stateOf('d1').actuated).toEqual([]);
  });
```

## G4. Keys and buttons

Three new files in `src/app/workbench/history/`. First `history-keys.ts`:

```ts
/**
 * What a key asks of the history: Ctrl+Z undoes, and Ctrl+Shift+Z or Ctrl+Y does it again. On a
 * Mac it is Cmd.
 */
export function historyKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === 'z') {
    return event.shiftKey ? 'redo' : 'undo';
  }
  return key === 'y' ? 'redo' : null;
}
```

`history-buttons.ts` and its template:

```ts
import { Component, inject } from '@angular/core';
import { HistoryStore } from './history-store';

/** The buttons to undo and redo, over a corner of the panel. */
@Component({
  selector: 'app-history-buttons',
  templateUrl: './history-buttons.html',
  styleUrl: './history-buttons.scss',
})
export class HistoryButtonsComponent {
  protected readonly history = inject(HistoryStore);
}
```

```html
<div class="buttons" role="group" aria-label="Deshacer y rehacer">
  <button
    type="button"
    aria-label="Deshacer"
    title="Deshacer (Ctrl+Z)"
    [disabled]="!history.canUndo()"
    (click)="history.undo()"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4 3 9l5 5M3 9h11a5.5 5.5 0 0 1 0 11h-4" />
    </svg>
  </button>
  <button
    type="button"
    aria-label="Rehacer"
    title="Rehacer (Ctrl+Mayús+Z)"
    [disabled]="!history.canRedo()"
    (click)="history.redo()"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m16 4 5 5-5 5M21 9H10a5.5 5.5 0 0 0 0 11h4" />
    </svg>
  </button>
</div>
```

And `history-buttons.scss`:

```scss
.buttons {
  display: flex;
  gap: 0.25rem;
}

button {
  display: grid;
  place-items: center;
  min-width: 2.4rem;
  min-height: 2.4rem;
  padding: 0.3rem;
  background: rgb(243 243 239 / 92%);

  // Only the arrow fades: the whole button would get lost over the dark plate.
  &:disabled {
    opacity: 1;
  }

  &:disabled svg {
    opacity: 0.35;
  }
}

svg {
  width: 1.3rem;
  height: 1.3rem;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
```

They go in the page, over the panel's corner, in `workbench-page.html`:

```diff
@@
 <app-parts-bin class="bin" />
 <app-panel class="panel" />
+<app-history-buttons class="history" />
 @if (workOrders.order() !== null) {
   <app-work-order class="order" />
```

`workbench-page.ts`:

```diff
@@
 import { AssemblyStore } from './assembly-store';
 import { BrowserStorage } from './browser-storage';
+import { HistoryButtonsComponent } from './history/history-buttons';
+import { historyKey } from './history/history-keys';
+import { HistoryStore } from './history/history-store';
 import { LogoEditorComponent } from './logo-editor/logo-editor';
 import { LogoEditorStore } from './logo-editor/logo-editor-store';
@@
   selector: 'app-workbench-page',
   imports: [
+    HistoryButtonsComponent,
     LogoEditorComponent,
     PanelComponent,
@@
   protected readonly workOrders = inject(WorkOrderStore);
   protected readonly logoEditor = inject(LogoEditorStore);
+  private readonly history = inject(HistoryStore);
   protected readonly delayRange = { min: MIN_DELAY_S, max: MAX_DELAY_S };
   protected readonly maxLabelLength = MAX_LABEL_LENGTH;
@@
       return;
     }
-    if (event.key === 'Escape') {
+    const asked = historyKey(event);
+    if (asked !== null) {
+      event.preventDefault();
+      this.history[asked]();
+    } else if (event.key === 'Escape') {
       this.store.cancel();
       this.store.select(null);
```

`workbench-page.scss`:

```diff
@@
 }

+// Over the panel's corner, across from the zoom. The panel is positioned, so without a position of
+// its own this would be under it, in sight but out of reach.
+.history {
+  position: relative;
+  grid-area: panel;
+  place-self: end start;
+  margin: 0 0 0.75rem 0.75rem;
+}
+
 .status {
   display: flex;
@@
     .bin,
     .panel,
+    .history,
     .status {
       visibility: hidden;
@@

 @include screens.phone {
+  .history {
+    margin: 0 0 0.5rem 0.5rem;
+  }
+
   .status {
     min-height: 3.2rem;
```

`panel/panel.scss`, so that the legend of «Ver tensión» is not under them:

```diff
@@
   position: absolute;
   bottom: 0.75rem;
-  left: 0.75rem;
+  // Clear of the buttons to undo and redo.
+  left: 6.5rem;
   right: 14rem;
   display: flex;
```

**Careful:** without `position: relative` the buttons can be seen but the panel takes every click, and no test notices, because jsdom has no layout. It has to be tried in a browser.

Tests:

- `history-keys.spec.ts`: Ctrl+Z, Cmd+Z and Ctrl+Z with capitals on undo; Ctrl+Shift+Z and Ctrl+Y redo; a plain Z, Ctrl+A and Ctrl+Alt+Z are `null`.
- `workbench-keys.spec.ts`, which has a timer placed and selected: let `press` take the keys held down and return `event.defaultPrevented`. Ctrl+Z takes the timer off and prevents the default, and Ctrl+Shift+Z puts it back; Ctrl+Z inside the label's field does neither; the buttons «Deshacer» and «Rehacer» do the same as the keys.

## G5. README

- In "How it is used", after the paragraph that starts "The panel is kept in the browser between visits": "Every change to the panel can be undone and done again, with the arrows in its corner or with Ctrl+Z and Ctrl+Shift+Z, as long as the power is off. Reloading the page forgets them."
- In the tree of folders, after `assembly.ts`: `├─ history.ts         the steps to undo and do again`.
- In the roadmap, a last row: `| Undo | Every change to the panel can be undone and done again, with the arrows on the panel or the keyboard; a device that was deleted comes back with its wires, and a wire let go of half way goes back to its place | Done |`.
- In [improvement-plan.md](improvement-plan.md), section F, take out the row about undo and redo.

## Try it in a browser before the report

With the mouse, and with the touch emulation of the developer tools at 390 × 844 and at 844 × 390. If you cannot, say in the report which ones were not tried.

1. Delete a device with wires and press Ctrl+Z: it comes back with them. Ctrl+Shift+Z deletes it again. The same with the two buttons, and with a finger.
2. Undo until the button turns off, and press Ctrl+Y: it still works.
3. «Vaciar panel» and Ctrl+Z: everything comes back. After a reload it is still there, and the buttons are off.
4. With the power on, the buttons are off and Ctrl+Z says why.
5. With «Ver tensión» on, the legend, the zoom and the buttons do not overlap.
6. Bend a wire and press Escape before letting go: on letting go, the wire is back in its place.
