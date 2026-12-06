import { Component, computed, input, output } from '@angular/core';
import {
  STATION_BUTTONS,
  type Box,
  type DeviceDef,
  type DeviceType,
  type TerminalDef,
} from '../../../core';

/** Colour of each device's housing, taken from the real hardware. */
const HOUSING: Readonly<Record<DeviceType, string>> = {
  'mcb-2p': '#f3f3ef',
  'psu-24v': '#a9afb4',
  'terminal-block': '#b9bdbf',
  'terminal-block-pe': '#3f9a4a',
  'np9-green': '#f3f3ef',
  'np9-red': '#f3f3ef',
  'nd9-24v': '#f3f3ef',
  'nd9-230v': '#f3f3ef',
  'push-button-station': '#e4e5e1',
  'mains-feed': '#3a3f44',
};

const TERMINAL_TEXT_GAP = 5.4;

/** Label tags are 14 mm wide, or as wide as the device when it is narrower, like a terminal block. */
const TAG_WIDTH = 14;
const TAG_FONT = 5;
const NARROW_TAG_FONT = 2.8;

/**
 * Draws any device from its catalog definition: housing, a few details of its face, its label tag
 * and its terminals. Used inside the panel's SVG, and as a still picture in the parts bin.
 */
@Component({
  selector: 'g[app-device]',
  templateUrl: './device.html',
  styleUrl: './device.scss',
  host: {
    class: 'device',
    '[attr.transform]': 'transform()',
    '[class.selected]': 'selected()',
    '[class.ghost]': 'ghost()',
    '[class.still]': 'still()',
  },
})
export class DeviceComponent {
  readonly def = input.required<DeviceDef>();
  readonly box = input.required<Box>();
  readonly label = input('');
  readonly selected = input(false);
  /** Drawn see-through, where a dragged device would land. */
  readonly ghost = input(false);
  /** A picture that does not respond to the pointer, as in the parts bin. */
  readonly still = input(false);
  readonly pendingTerminal = input<string | null>(null);
  readonly pendingSlot = input(false);
  readonly overloaded = input<readonly string[]>([]);

  readonly terminalPick = output<string>();
  readonly bodyGrab = output<PointerEvent>();
  readonly slotPick = output();

  protected readonly stationButtons = STATION_BUTTONS;
  protected readonly transform = computed(
    () => `translate(${String(this.box().x)} ${String(this.box().y)})`,
  );
  protected readonly housing = computed(() => HOUSING[this.def().type]);
  protected readonly tabIndex = computed(() => (this.still() || this.ghost() ? -1 : 0));
  protected readonly tag = computed(() => {
    const narrow = this.def().width < TAG_WIDTH;
    return {
      width: narrow ? this.def().width - 0.4 : TAG_WIDTH,
      fontSize: narrow ? NARROW_TAG_FONT : TAG_FONT,
    };
  });

  protected grab(event: PointerEvent): void {
    if (this.still() || this.ghost()) {
      return;
    }
    event.stopPropagation();
    this.bodyGrab.emit(event);
  }

  protected pick(terminal: string, event: Event): void {
    event.stopPropagation();
    if (!this.still() && !this.ghost()) {
      this.terminalPick.emit(terminal);
    }
  }

  protected pickSlot(event: Event): void {
    event.stopPropagation();
    if (!this.still() && !this.ghost()) {
      this.slotPick.emit();
    }
  }

  /** Keeps a press on a terminal or a slot from starting a pan of the panel. */
  protected hold(event: Event): void {
    event.stopPropagation();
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
