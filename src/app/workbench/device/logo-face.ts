import { Component, computed, input, output } from '@angular/core';
import { IO_COUNT, type DeviceState, type DeviceType } from '../../../core';

/** The keys on the front of a LOGO, around OK. */
const LOGO_KEYS = [
  { id: 'C1', name: '▲', x: 52, y: 25 },
  { id: 'C2', name: '►', x: 58.4, y: 31.4 },
  { id: 'C3', name: '▼', x: 52, y: 37.8 },
  { id: 'C4', name: '◄', x: 45.6, y: 31.4 },
  { id: 'OK', name: 'OK', x: 52, y: 31.4 },
] as const;
/** What fits on the LOGO's screen. */
const SCREEN = { lines: 4, letters: 17 };
const LINE_OF_WORD = new RegExp(`.{1,${String(SCREEN.letters)}}`, 'gu');

/**
 * A message cut into the lines of the LOGO's screen, between words where it can; a word too long
 * for a line goes on in the next.
 */
function screenLines(message: string): string[] {
  const lines: string[] = [];
  for (const word of message.split(/\s+/).filter((part) => part !== '')) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= SCREEN.letters) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(...(word.match(LINE_OF_WORD) ?? []));
    }
  }
  return lines.slice(0, SCREEN.lines);
}

/** A key of the LOGO going down or up, with the event that did it. */
export interface KeyEvent {
  readonly key: string;
  readonly event: Event;
}

/**
 * The front of a LOGO: its screen, or the keys around OK. The device draws each in its own layer,
 * so the wires never cover a key.
 */
@Component({
  selector: 'g[app-logo-face]',
  templateUrl: './logo-face.html',
  styleUrl: './logo-face.scss',
})
export class LogoFaceComponent {
  readonly part = input.required<'screen' | 'keys'>();
  readonly type = input.required<DeviceType>();
  readonly state = input.required<DeviceState>();
  readonly label = input('');
  /** The keys' `tabindex`: out of reach on a picture. */
  readonly tabStop = input(0);

  readonly pressed = output<KeyEvent>();
  readonly released = output<KeyEvent>();

  protected readonly keys = LOGO_KEYS;
  /** The inputs and outputs as the screen shows them, all off while it has no power. */
  protected readonly inputs = computed(
    () => this.state().logo?.inputs ?? new Array<boolean>(IO_COUNT.input).fill(false),
  );
  protected readonly outputs = computed(
    () => this.state().logo?.outputs ?? new Array<boolean>(IO_COUNT.output).fill(false),
  );
  /** The message on the screen, cut into lines; none when it shows its inputs and outputs. */
  protected readonly lines = computed(() => screenLines(this.state().logo?.messages[0] ?? ''));
  protected readonly running = computed(() => this.state().logo !== undefined);

  protected isDown(key: string): boolean {
    return this.state().actuated.includes(key);
  }
}
