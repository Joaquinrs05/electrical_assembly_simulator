import { Component, computed, inject } from '@angular/core';
import {
  BLOCK_SPECS,
  DEFAULT_CLOCK_S,
  PARAM_RULES,
  blockName,
  canName,
  clockAt,
  dateOf,
  type Block,
  type BlockKind,
  type ParamKind,
} from '../../../core';
import { LogoEditorStore } from './logo-editor-store';
import { BLOCK_NAME } from './logo-texts';
import {
  WEEKDAYS,
  decimal,
  duration,
  isoDate,
  optionText,
  paramLabel,
  timeOfDay,
} from './param-texts';

/** One line of the form: a parameter, or another block it watches. */
interface Field {
  /** The block and the parameter, so each block gets its own inputs. */
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly kind: ParamKind | 'watch';
  readonly value: number;
  readonly text: string;
  readonly options: readonly { readonly value: number; readonly name: string }[];
  /** The block whose value it takes, or an empty text for its own. */
  readonly source: string;
  /** The blocks it can take its value from. */
  readonly sources: readonly { readonly id: string; readonly name: string }[];
}

/** Blocks that depend on the date and time. */
const CLOCKED: readonly BlockKind[] = ['weekly', 'yearly', 'astro', 'data-log'];

/**
 * The parameters of the selected block of a LOGO program. A number can be written or taken from
 * another block, as «Referencia» does in LOGO!Soft.
 */
@Component({
  selector: 'app-logo-params',
  templateUrl: './logo-params.html',
  styleUrl: './logo-params.scss',
})
export class LogoParamsComponent {
  protected readonly store = inject(LogoEditorStore);
  protected readonly weekdays = WEEKDAYS;

  protected readonly fields = computed<readonly Field[]>(() => {
    const block = this.store.selectedBlock();
    if (block === null) {
      return [];
    }
    const { params, watches } = BLOCK_SPECS[block.kind];
    return [...watches, ...Object.keys(params)].map((key) => this.field(block, key));
  });

  /** The LOGO's clock when it gets power, for the blocks that look at it. */
  protected readonly clock = computed(() => {
    const block = this.store.selectedBlock();
    if (block === null || !CLOCKED.includes(block.kind)) {
      return null;
    }
    const { date, minute } = dateOf(this.store.program().clockS ?? DEFAULT_CLOCK_S);
    return `${isoDate(date)}T${timeOfDay(minute)}`;
  });

  protected hasDay(value: number, day: number): boolean {
    return (value & (1 << day)) !== 0;
  }

  protected toggleDay(key: string, value: number, day: number): void {
    this.store.setParam(key, value ^ (1 << day));
  }

  protected write(field: Field, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) {
      return;
    }
    const value = this.read(field.kind, input);
    if (!this.store.setParam(field.key, value)) {
      input.value = field.text;
    }
  }

  protected takeFrom(key: string, event: Event): void {
    if (event.target instanceof HTMLSelectElement) {
      const source = event.target.value;
      this.store.setRef(key, source === '' ? null : source);
    }
  }

  protected setText(event: Event): void {
    if (event.target instanceof HTMLTextAreaElement) {
      this.store.setText(event.target.value);
    }
  }

  protected setClock(event: Event): void {
    if (event.target instanceof HTMLInputElement && event.target.value !== '') {
      const [date = '', time = ''] = event.target.value.split('T');
      this.store.setClock(clockAt(dateNumber(date), minutesOf(time)));
    }
  }

  protected now(): void {
    const now = new Date();
    const date = now.getFullYear() * 10_000 + (now.getMonth() + 1) * 100 + now.getDate();
    this.store.setClock(clockAt(date, now.getHours() * 60 + now.getMinutes()));
  }

  private read(kind: Field['kind'], input: HTMLInputElement | HTMLSelectElement): number {
    if (kind === 'switch') {
      return input instanceof HTMLInputElement && input.checked ? 1 : 0;
    }
    if (kind === 'clock') {
      return input.value === '' ? -1 : minutesOf(input.value);
    }
    if (kind === 'date') {
      return dateNumber(input.value);
    }
    return input.value.trim() === '' ? Number.NaN : Number(input.value.replace(',', '.'));
  }

  private field(block: Block, key: string): Field {
    const rule = PARAM_RULES[key];
    const value = block.params[key] ?? 0;
    const watched = BLOCK_SPECS[block.kind].watches.includes(key);
    const kind = watched ? 'watch' : (rule?.kind ?? 'integer');
    return {
      id: `${block.id}:${key}`,
      key,
      label: paramLabel(block.kind, key),
      kind,
      value,
      text: fieldText(kind, value),
      options: (rule?.options ?? []).map((option) => ({
        value: option,
        name: optionText(key, option),
      })),
      source: block.refs?.[key] ?? '',
      sources: this.store
        .program()
        .blocks.filter((other) => other.id !== block.id && canName(block.kind, key, other.kind))
        .map((other) => ({
          id: other.id,
          name: `${blockName(other)} · ${BLOCK_NAME[other.kind]}`,
        })),
    };
  }

  /** A long time, written also in minutes or hours. */
  protected longTime(field: Field): string | null {
    return field.kind === 'time' && field.value >= 60 ? duration(field.value) : null;
  }
}

function fieldText(kind: Field['kind'], value: number): string {
  if (kind === 'clock') {
    return timeOfDay(value);
  }
  return kind === 'date' ? isoDate(value) : decimal(value);
}

/** 2026-12-20 as 20261220. */
function dateNumber(date: string): number {
  return Number(date.replaceAll('-', ''));
}

/** 08:30 as 510. */
function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
