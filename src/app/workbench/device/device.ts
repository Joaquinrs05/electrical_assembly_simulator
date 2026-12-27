import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import {
  DEFAULT_DEVICE_STATE,
  STATION_BUTTONS,
  delayOf,
  modeOf,
  timerSwitched,
  type Box,
  type DeviceDef,
  type DeviceSettings,
  type DeviceState,
  type DeviceType,
  type TerminalDef,
} from '../../../core';
import type { SupplyState } from '../simulation-store';

/** Colour of each device's housing, taken from the real hardware. */
const HOUSING: Readonly<Record<DeviceType, string>> = {
  'mcb-2p': '#f3f3ef',
  'psu-24v': '#a9afb4',
  'terminal-block': '#b9bdbf',
  'terminal-block-pe': '#3f9a4a',
  'np9-green': '#f3f3ef',
  'np9-red': '#f3f3ef',
  'selector-2p': '#f3f3ef',
  'selector-3p': '#f3f3ef',
  'selector-key': '#f3f3ef',
  'limit-switch': '#6d7f8f',
  nd9: '#f3f3ef',
  jd9: '#f1f1ed',
  'push-button-station': '#e4e5e1',
  'mains-feed': '#3a3f44',
  'relay-2co': '#1f2124',
  'relay-3co': '#1f2124',
  contactor: '#dcdcd6',
  timer: '#eceae4',
  'sensor-2w': '#c9ced3',
  'sensor-3w': '#c9ced3',
  'logo-230rce': '#8e979d',
  'logo-12-24rce': '#8e979d',
};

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

/** A message cut into the lines of the LOGO's screen, between words where it can. */
function screenLines(message: string): string[] {
  const lines: string[] = [];
  for (const word of message.split(/\s+/).filter((part) => part !== '')) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= SCREEN.letters) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word.slice(0, SCREEN.letters));
    }
  }
  return lines.slice(0, SCREEN.lines);
}

/** A click is a `PointerEvent` too, so the type of the event has to be looked at as well. */
function isPointerDown(event: Event): event is PointerEvent {
  return event instanceof PointerEvent && event.type === 'pointerdown';
}

const TERMINAL_TEXT_GAP = 5.4;
const MIN_NUMBERED_WIDTH = 8;

/** The timer dial goes from 0 to 10 s over three quarters of a turn, like the real potentiometers. */
const DIAL = { cx: 9, cy: 34, length: 4.6, fullScaleS: 10, sweepDeg: 270 };

/** Label tags are 14 mm wide, or as wide as the device when it is narrower, like a terminal block. */
const TAG_WIDTH = 14;
const TAG_FONT = 5;
const NARROW_TAG_FONT = 2.8;

/**
 * Which part of the device to draw. The panel draws every body, then the wires, then the controls
 * (terminals, buttons, levers, slots) of every device, so the wires never cover what is clicked:
 * the screws sit on top of the wire ends, as on a real panel.
 */
export type DeviceLayer = 'whole' | 'body' | 'controls';

/** Pressing or letting go of one of the device's actuators. */
export interface Operation {
  readonly actuator: string;
  readonly action: 'press' | 'release';
}

/**
 * Draws any device from its catalog definition: housing, the details of its face in their current
 * state (lever, buttons, lamps, LED), its label tag and its terminals. Used inside the panel's SVG,
 * and as a still picture in the parts bin.
 */
@Component({
  selector: 'g[app-device]',
  imports: [NgTemplateOutlet],
  templateUrl: './device.html',
  styleUrl: './device.scss',
  host: {
    class: 'device',
    '[attr.transform]': 'transform()',
    '[class.selected]': 'selected()',
    '[class.ghost]': 'ghost()',
    '[class.still]': 'still()',
    '[class.fixed]': 'def().fixed === true',
  },
})
export class DeviceComponent {
  readonly def = input.required<DeviceDef>();
  readonly box = input.required<Box>();
  readonly layer = input<DeviceLayer>('whole');
  readonly label = input('');
  readonly selected = input(false);
  /** Drawn see-through, where a dragged device would land. */
  readonly ghost = input(false);
  /** A picture that does not respond to the pointer, as in the parts bin. */
  readonly still = input(false);
  readonly pendingTerminal = input<string | null>(null);
  readonly pendingSlot = input(false);
  readonly overloaded = input<readonly string[]>([]);
  /** Terminals marked by the work order's checker. */
  readonly flagged = input<readonly string[]>([]);
  readonly state = input<DeviceState>(DEFAULT_DEVICE_STATE);
  /** Loads that are lit right now. */
  readonly lit = input<readonly string[]>([]);
  /** A power supply giving 24 V. */
  readonly active = input(false);
  /** A power supply that protected itself. */
  readonly protecting = input(false);
  /** The classroom supply, shown by the indicator on the mains feed. */
  readonly supply = input<SupplyState>('off');
  /** What the user has set on the device, such as a timer's delay. */
  readonly settings = input<DeviceSettings | undefined>(undefined);

  readonly terminalPick = output<string>();
  readonly bodyGrab = output<PointerEvent>();
  readonly slotPick = output();
  readonly operate = output<Operation>();
  /** The function dial of a timer relay was turned. */
  readonly dialTurn = output();

  protected readonly stationButtons = STATION_BUTTONS;
  protected readonly transform = computed(
    () => `translate(${String(this.box().x)} ${String(this.box().y)})`,
  );
  protected readonly housing = computed(() => HOUSING[this.def().type]);
  protected readonly interactive = computed(() => !this.still() && !this.ghost());
  protected readonly showBody = computed(() => this.layer() !== 'controls');
  protected readonly showControls = computed(() => this.layer() !== 'body');
  /** Terminal numbers fit only on devices wider than a terminal block, whose clamps are all one point anyway. */
  protected readonly showsNumbers = computed(() => this.def().width >= MIN_NUMBERED_WIDTH);
  protected readonly tabIndex = computed(() => (this.interactive() ? 0 : -1));
  /** Any coil of the device is energized. */
  protected readonly coilOn = computed(() => this.state().energized.length > 0);
  /** For a timer relay: its delay and function, its supply and contacts, and where the dial points. */
  protected readonly timerFace = computed(() => {
    const timer = this.def().timer;
    if (timer === undefined) {
      return null;
    }
    const delayS = delayOf(timer, this.settings());
    const angle =
      ((Math.min(delayS, DIAL.fullScaleS) / DIAL.fullScaleS) * DIAL.sweepDeg - 135) *
      (Math.PI / 180);
    return {
      delay: String(delayS).replace('.', ','),
      onDelay: modeOf(timer, this.settings()) === 'on-delay',
      energized: this.state().energized.includes(timer.supply),
      switched: timerSwitched(timer, this.state(), this.settings()),
      pointer: {
        x: DIAL.cx + DIAL.length * Math.sin(angle),
        y: DIAL.cy - DIAL.length * Math.cos(angle),
      },
    };
  });
  protected readonly tag = computed(() => {
    const narrow = this.def().width < TAG_WIDTH;
    return {
      width: narrow ? this.def().width - 0.4 : TAG_WIDTH,
      fontSize: narrow ? NARROW_TAG_FONT : TAG_FONT,
    };
  });

  protected grab(event: PointerEvent): void {
    if (!this.interactive() || this.def().fixed === true) {
      return;
    }
    event.stopPropagation();
    this.bodyGrab.emit(event);
  }

  protected pick(terminal: string, event: Event): void {
    event.stopPropagation();
    if (this.interactive()) {
      this.terminalPick.emit(terminal);
    }
  }

  protected pickSlot(event: Event): void {
    event.stopPropagation();
    if (this.interactive()) {
      this.slotPick.emit();
    }
  }

  /**
   * An actuator goes down; a momentary button keeps the pointer until it is let go. A lever or a
   * knob moves with a click, which has no pointer to keep: a finger is already gone by then, and
   * asking for it is an error.
   */
  protected press(actuator: string, event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    if (isPointerDown(event) && event.target instanceof Element) {
      event.target.setPointerCapture(event.pointerId);
    }
    if (this.interactive()) {
      this.operate.emit({ actuator, action: 'press' });
    }
  }

  protected release(actuator: string, event: Event): void {
    event.stopPropagation();
    if (this.interactive()) {
      this.operate.emit({ actuator, action: 'release' });
    }
  }

  protected turnDial(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    if (this.interactive()) {
      this.dialTurn.emit();
    }
  }

  /** Keeps a press on a terminal, a slot or a lever from starting a pan or a drag. */
  protected hold(event: Event): void {
    event.stopPropagation();
  }

  /** A LOGO's inputs and outputs as its screen shows them, and whether it runs. */
  protected readonly logoInputs = computed(
    () => this.state().logo?.inputs ?? [false, false, false, false, false, false, false, false],
  );
  protected readonly logoOutputs = computed(
    () => this.state().logo?.outputs ?? [false, false, false, false],
  );
  /** The message on the LOGO's screen, cut into lines; none when it shows its inputs and outputs. */
  protected readonly logoLines = computed(() => screenLines(this.state().logo?.messages[0] ?? ''));
  protected readonly logoKeys = LOGO_KEYS;
  protected readonly logoRunning = computed(() => this.state().logo !== undefined);

  /** Where a selector's knob points, in degrees: −45 at I (or 0 on two positions), 45 at II or I. */
  protected readonly knobAngle = computed(() => {
    const actuated = this.state().actuated;
    if (actuated.includes('left')) {
      return -45;
    }
    if (actuated.includes('right') || actuated.includes('turn')) {
      return 45;
    }
    return this.def().type === 'selector-3p' ? 0 : -45;
  });

  protected isOn(actuator: string): boolean {
    return this.state().actuated.includes(actuator);
  }

  protected isLit(load: string): boolean {
    return this.lit().includes(load);
  }

  protected terminalAt(terminal: TerminalDef): string {
    return `translate(${String(terminal.x)} ${String(terminal.y)})`;
  }

  /** Where the terminal's number goes: on the side away from the wire. */
  protected numberAt(terminal: TerminalDef): { readonly x: number; readonly y: number } {
    switch (terminal.side) {
      case 'top':
        return { x: 0, y: TERMINAL_TEXT_GAP + 1 };
      case 'bottom':
        return { x: 0, y: -TERMINAL_TEXT_GAP + 1 };
      case 'left':
        return { x: TERMINAL_TEXT_GAP, y: 1 };
      case 'right':
        return { x: -TERMINAL_TEXT_GAP, y: 1 };
    }
  }

  protected isOverloaded(terminal: TerminalDef): boolean {
    return this.overloaded().includes(terminal.id);
  }
}
