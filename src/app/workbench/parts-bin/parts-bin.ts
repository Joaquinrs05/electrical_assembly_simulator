import { Component, inject } from '@angular/core';
import { PARTS_BIN, deviceDef, toggleExtra, type DeviceType, type PanelExtra } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { DeviceComponent } from '../device/device';

const PICTURE_MARGIN = 3;

/**
 * The parts bin: every device of the class panel, ready to drag onto a rail or to tap and place,
 * and the rails and ducts that can be fitted on the plate or taken off.
 */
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

  /** Rails and ducts that are not always on the plate. */
  protected readonly extras: readonly { readonly extra: PanelExtra; readonly name: string }[] = [
    { extra: 'lower-rail', name: 'Carril DIN de abajo' },
    { extra: 'second-duct', name: 'Segunda canaleta' },
  ];

  protected toggle(extra: PanelExtra): void {
    this.store.change((assembly) => toggleExtra(assembly, extra));
  }

  protected fitted(extra: PanelExtra): boolean {
    return (this.store.assembly().extras ?? []).includes(extra);
  }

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
