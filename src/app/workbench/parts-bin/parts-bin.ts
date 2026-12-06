import { Component, inject } from '@angular/core';
import { PARTS_BIN, deviceDef, type DeviceType } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { DeviceComponent } from '../device/device';

const PICTURE_MARGIN = 3;

/** The parts bin: every device of the class panel, ready to drag onto a rail or to tap and place. */
@Component({
  selector: 'app-parts-bin',
  host: { '[class.locked]': 'store.locked()' },
  imports: [DeviceComponent],
  templateUrl: './parts-bin.html',
  styleUrl: './parts-bin.scss',
})
export class PartsBinComponent {
  protected readonly store = inject(AssemblyStore);

  protected readonly items = PARTS_BIN.map((type) => {
    const def = deviceDef(type);
    const viewBox = [
      -PICTURE_MARGIN,
      -PICTURE_MARGIN,
      def.width + 2 * PICTURE_MARGIN,
      def.height + 2 * PICTURE_MARGIN,
    ].join(' ');
    return { type, def, box: { x: 0, y: 0, width: def.width, height: def.height }, viewBox };
  });

  /** Starts a drag; if the press ends without leaving the bin, it becomes a tap. */
  protected grab(type: DeviceType, event: PointerEvent): void {
    event.preventDefault();
    this.store.startPlacing(type, { x: event.clientX, y: event.clientY });
  }

  /** Keyboard and taps: the device stays in hand until the panel is tapped. */
  protected take(type: DeviceType): void {
    if (this.store.placing() !== type) {
      this.store.startPlacing(type);
    }
  }
}
