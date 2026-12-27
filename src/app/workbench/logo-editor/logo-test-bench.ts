import { Injectable, computed, inject, signal } from '@angular/core';
import {
  EMPTY_MEMORY,
  EMPTY_PROGRAM,
  IO_COUNT,
  messagesOf,
  scan,
  type LogoInputs,
  type LogoMemory,
  type LogoProgram,
  type ScanResult,
} from '../../../core';
import { FRAME_SCHEDULER } from '../frame-scheduler';

/** A frame longer than this counts as this long, so timers do not jump. */
const MAX_FRAME_S = 0.25;
/** The longest step of simulated time: a LOGO pulse shorter than this would be missed. */
const MAX_STEP_S = 0.05;

const off = (count: number): boolean[] => Array.from({ length: count }, () => false);

function atRest(): LogoInputs {
  return {
    digital: off(IO_COUNT.input),
    analog: Array.from({ length: IO_COUNT.analogInput }, () => 0),
    cursor: off(IO_COUNT.cursor),
    functionKeys: off(IO_COUNT.functionKey),
    ok: false,
  };
}

const swapped = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((other, at) => (at === index ? item : other));

/**
 * Trying a LOGO program out on its own, like LOGO!Soft's simulation: the inputs are switched by
 * hand, the analog inputs and the keys too, and time runs or is skipped ahead.
 */
@Injectable({ providedIn: 'root' })
export class LogoTestBench {
  private readonly scheduler = inject(FRAME_SCHEDULER);
  private program: LogoProgram = EMPTY_PROGRAM;
  private memory: LogoMemory = EMPTY_MEMORY;
  private frame: number | null = null;
  private lastFrameMs: number | null = null;
  private readonly result = signal<ScanResult | null>(null);

  readonly testing = signal(false);
  readonly inputs = signal<LogoInputs>(atRest());
  readonly outputs = computed(() => this.result()?.outputs ?? []);
  readonly analogOutputs = computed(() => this.result()?.analogOutputs ?? []);
  /** The bit each block gives. */
  readonly values = computed<ReadonlyMap<string, boolean>>(
    () => this.result()?.values ?? new Map<string, boolean>(),
  );
  /** The analog or actual value of each block that has one. */
  readonly numbers = computed<ReadonlyMap<string, number>>(
    () => this.result()?.numbers ?? new Map<string, number>(),
  );
  readonly messages = computed(() => {
    const result = this.result();
    return result === null ? [] : messagesOf(this.program, result.memory);
  });
  readonly log = computed(() => this.result()?.memory.log ?? []);
  /** What the LOGO's clock shows. */
  readonly clockS = computed(() => this.result()?.memory.clockS ?? 0);

  start(program: LogoProgram): void {
    this.program = program;
    this.memory = EMPTY_MEMORY;
    this.inputs.set(atRest());
    this.testing.set(true);
    this.tick(0);
    this.startClock();
  }

  stop(): void {
    if (this.frame !== null) {
      this.scheduler?.cancel(this.frame);
    }
    this.frame = null;
    this.lastFrameMs = null;
    this.testing.set(false);
    this.result.set(null);
  }

  /** Goes on with the program as edited, keeping what its blocks remember. */
  use(program: LogoProgram): void {
    this.program = program;
    if (this.testing()) {
      this.tick(0);
    }
  }

  toggleInput(index: number): void {
    const { digital } = this.inputs();
    this.set({ digital: swapped(digital, index, !(digital[index] ?? false)) });
  }

  setAnalog(index: number, value: number): void {
    this.set({ analog: swapped(this.inputs().analog, index, value) });
  }

  /** A cursor or function key goes down or up. */
  key(keys: 'cursor' | 'functionKeys', index: number, held: { readonly down: boolean }): void {
    this.set({ [keys]: swapped(this.inputs()[keys], index, held.down) });
  }

  /** The OK key, pressed and let go. */
  acknowledge(): void {
    this.set({ ok: true });
    this.set({ ok: false });
  }

  /** One cycle of the program, `dtS` seconds after the last one. */
  tick(dtS: number): void {
    const result = scan(this.program, this.inputs(), this.memory, dtS);
    this.memory = result.memory;
    this.result.set(result);
  }

  /** Lets time go by in short cycles, so no pulse is missed. */
  private run(seconds: number): void {
    const steps = Math.max(1, Math.ceil(seconds / MAX_STEP_S));
    for (let step = 0; step < steps; step++) {
      this.tick(seconds / steps);
    }
  }

  private set(change: Partial<LogoInputs>): void {
    this.inputs.set({ ...this.inputs(), ...change });
    this.tick(0);
  }

  private startClock(): void {
    const scheduler = this.scheduler;
    if (scheduler === null || this.frame !== null) {
      return;
    }
    const step = (timeMs: number): void => {
      const elapsedS = this.lastFrameMs === null ? 0 : (timeMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = timeMs;
      this.run(Math.min(elapsedS, MAX_FRAME_S));
      this.frame = scheduler.request(step);
    };
    this.frame = scheduler.request(step);
  }
}
