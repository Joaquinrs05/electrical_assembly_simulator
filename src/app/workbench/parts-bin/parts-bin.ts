import { Component, computed, inject } from '@angular/core';
import { DUCT_SIZES, PARTS_BIN, deviceDef, type DeviceType } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { LayoutEditor } from '../panel/layout-editor';
import { DeviceComponent } from '../device/device';

const PICTURE_MARGIN = 3;

/**
 * The parts bin: every device of the class panel, ready to drag onto a rail or to tap and place,
 * and rails and ducts to add to the plate, with what can be changed of the one chosen.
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
  protected readonly layout = inject(LayoutEditor);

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

  protected readonly additions = [
    { kind: 'rail', name: 'Carril DIN' },
    { kind: 'duct', name: 'Canaleta' },
  ] as const;

  protected readonly plateSize = computed(() => {
    const { width, height } = this.store.layout();
    return `Placa de ${String(width)} × ${String(height)} mm`;
  });

  /** The rail or duct chosen on the panel, and the sizes a duct can be. */
  protected readonly chosen = computed(() => {
    const selection = this.store.selection();
    if (selection?.kind !== 'rail' && selection?.kind !== 'duct') {
      return null;
    }
    const index = Number(selection.id);
    const number = String(index + 1);
    return selection.kind === 'rail'
      ? { index, name: `Carril DIN ${number}`, sizes: [], size: null }
      : {
          index,
          name: `Canaleta ${number}`,
          sizes: DUCT_SIZES,
          size: this.store.layout().ducts[index]?.height ?? null,
        };
  });

  protected add(kind: 'rail' | 'duct'): void {
    if (kind === 'rail') {
      this.layout.addRail();
    } else {
      this.layout.addDuct();
    }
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
