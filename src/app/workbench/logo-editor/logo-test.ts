import { Component, computed, inject } from '@angular/core';
import { CURSOR_ARROWS, blockById, blockName, dateOf, type BlockKind } from '../../../core';
import { LogoEditorStore } from './logo-editor-store';
import { LogoTestBench } from './logo-test-bench';
import { decimal, isoDate, timeOfDay } from './param-texts';

const CLOCKED: readonly BlockKind[] = ['weekly', 'yearly', 'astro', 'data-log'];

/**
 * The controls to try a LOGO program out: its inputs, its outputs and, when the program uses
 * them, the analog inputs, the keys, the messages, the clock and the data log.
 */
@Component({
  selector: 'app-logo-test',
  templateUrl: './logo-test.html',
  styleUrl: './logo-test.scss',
})
export class LogoTestComponent {
  protected readonly bench = inject(LogoTestBench);
  private readonly store = inject(LogoEditorStore);

  protected readonly arrows = CURSOR_ARROWS;
  protected readonly skips = [
    { name: '+10 s', seconds: 10 },
    { name: '+1 min', seconds: 60 },
    { name: '+1 h', seconds: 3600 },
    { name: '+1 día', seconds: 86_400 },
  ];

  protected readonly uses = computed(() => {
    const kinds = new Set(this.store.program().blocks.map((block) => block.kind));
    return {
      cursor: kinds.has('cursor'),
      functionKeys: kinds.has('function-key'),
      messages: kinds.has('message'),
      log: kinds.has('data-log'),
      clock: CLOCKED.some((kind) => kinds.has(kind)),
    };
  });

  /** The analog inputs of the program, by number, with their value and their volts. */
  protected readonly analogInputs = computed(() =>
    this.numbersOf('analog-input').map((number) => {
      const value = this.bench.inputs().analog[number - 1] ?? 0;
      return { number, value, volts: `${decimal(value / 100)} V` };
    }),
  );

  protected readonly analogOutputs = computed(() =>
    this.numbersOf('analog-output').map((number) => ({
      number,
      value: this.bench.analogOutputs()[number - 1] ?? 0,
    })),
  );

  protected readonly clock = computed(() => this.moment(this.bench.clockS()));

  /** The data log, the last line first. */
  protected readonly log = computed(() =>
    [...this.bench.log()]
      .reverse()
      .map((row) => ({ at: this.moment(row.clockS), values: row.values })),
  );

  /** The names of the blocks the data log writes down. */
  protected readonly logged = computed(() => {
    const program = this.store.program();
    const block = program.blocks.find((other) => other.kind === 'data-log');
    return ['log1', 'log2', 'log3', 'log4'].flatMap((key) => {
      const named = blockById(program, block?.refs?.[key] ?? '');
      return named === undefined ? [] : [blockName(named)];
    });
  });

  protected slide(number: number, event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.bench.setAnalog(number - 1, Number(event.target.value));
    }
  }

  private numbersOf(kind: BlockKind): number[] {
    const numbers = this.store
      .program()
      .blocks.filter((block) => block.kind === kind)
      .map((block) => block.params['number'] ?? 1);
    return [...new Set(numbers)].sort((a, b) => a - b);
  }

  private moment(clockS: number): string {
    const { date, minute } = dateOf(clockS);
    const seconds = String(Math.floor(clockS) % 60).padStart(2, '0');
    return `${isoDate(date)} ${timeOfDay(minute)}:${seconds}`;
  }
}
