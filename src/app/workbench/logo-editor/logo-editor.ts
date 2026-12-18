import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { BLOCK_SPECS, blockName, type Block, type BlockKind, type Point } from '../../../core';
import { toPlate } from '../panel/view';
import { blockSize, canvasBox, inputPin, linkPath, outputPin } from './block-geometry';
import { CanvasView } from './canvas-view';
import { BLOCK_NAME, BLOCK_SYMBOL, NEGATED, PALETTE, PARAM_LABEL, paramsText } from './logo-texts';
import { LogoEditorStore } from './logo-editor-store';

interface Drag {
  readonly id: string;
  readonly grab: Point;
  readonly start: Point;
  readonly at: Point;
}

const IO_KINDS: readonly BlockKind[] = ['input', 'output', 'flag', 'hi', 'lo'];

/**
 * The LOGO program editor, drawn like LOGO!Soft: a palette of blocks, a canvas where blocks are
 * moved and joined output to input, the parameters of the selected block, and a test mode with
 * the inputs switched by hand. The program is edited by the store; this only draws it.
 */
@Component({
  selector: 'app-logo-editor',
  templateUrl: './logo-editor.html',
  styleUrl: './logo-editor.scss',
  host: {
    '(window:keydown)': 'onKey($event)',
    '(window:pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'onPointerUp()',
  },
})
export class LogoEditorComponent {
  protected readonly store = inject(LogoEditorStore);
  private readonly document = inject(DOCUMENT);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private readonly drag = signal<Drag | null>(null);

  protected readonly palette = PALETTE;
  protected readonly names = BLOCK_NAME;
  protected readonly paramLabels = PARAM_LABEL;
  protected readonly inputNumbers = [0, 1, 2, 3, 4, 5, 6, 7];

  /** The blocks as drawn: a dragged block at the pointer. */
  private readonly shown = computed<readonly Block[]>(() => {
    const drag = this.drag();
    return this.store
      .program()
      .blocks.map((block) =>
        drag !== null && block.id === drag.id ? { ...block, at: drag.at } : block,
      );
  });

  /** Zoom, visible size and dragging of the canvas. */
  protected readonly canvas = new CanvasView(() => this.area().nativeElement);

  /** The canvas: the visible view at least, and past the blocks so they can go further. */
  protected readonly box = computed(() => {
    const box = canvasBox({ blocks: this.shown() }, this.canvas.view());
    const zoom = this.canvas.zoom();
    return {
      viewBox: `0 0 ${String(box.width)} ${String(box.height)}`,
      width: box.width * zoom,
      height: box.height * zoom,
    };
  });

  protected readonly blocks = computed(() => {
    const selection = this.store.selection();
    const values = this.store.values();
    return this.shown().map((block) => ({
      block,
      ...blockSize(block.kind),
      name: blockName(block),
      symbol: BLOCK_SYMBOL[block.kind],
      negated: NEGATED.includes(block.kind),
      io: IO_KINDS.includes(block.kind),
      pins: BLOCK_SPECS[block.kind].pins.map((label, index) => ({
        index,
        label,
        y: inputPin(block, index).y - block.at.y,
      })),
      params: paramsText(block.kind, block.params),
      on: values.get(block.id) === true,
      selected: selection?.kind === 'block' && selection.id === block.id,
      pending: this.store.pending() === block.id,
    }));
  });

  protected readonly links = computed(() => {
    const byId = new Map(this.shown().map((block) => [block.id, block]));
    const selection = this.store.selection();
    const values = this.store.values();
    return this.shown().flatMap((block) =>
      block.inputs.flatMap((source, pin) => {
        const from = source === null ? undefined : byId.get(source);
        if (from === undefined || source === null) {
          return [];
        }
        const selected =
          selection?.kind === 'link' && selection.to === block.id && selection.pin === pin;
        return [
          {
            key: `${block.id}:${String(pin)}`,
            d: linkPath(outputPin(from), inputPin(block, pin)),
            on: values.get(source) === true,
            selected,
          },
        ];
      }),
    );
  });

  protected readonly selectedName = computed(() => {
    const block = this.store.selectedBlock();
    return block === null ? '' : blockName(block);
  });

  protected readonly selectedParams = computed(() => {
    const block = this.store.selectedBlock();
    return block === null
      ? []
      : Object.entries(block.params).map(([key, value]) => ({ key, value }));
  });

  protected grab(id: string, event: PointerEvent): void {
    event.stopPropagation();
    const point = this.toCanvas(event);
    const block = this.store.program().blocks.find((candidate) => candidate.id === id);
    if (point === null || block === undefined) {
      this.store.select(id);
      return;
    }
    const grab = { x: point.x - block.at.x, y: point.y - block.at.y };
    this.drag.set({ id, grab, start: point, at: block.at });
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.canvas.movePan(event)) {
      return;
    }
    const drag = this.drag();
    const point = drag === null ? null : this.toCanvas(event);
    if (drag !== null && point !== null) {
      this.drag.set({ ...drag, at: { x: point.x - drag.grab.x, y: point.y - drag.grab.y } });
    }
  }

  protected onPointerUp(): void {
    this.canvas.endPan();
    const drag = this.drag();
    this.drag.set(null);
    if (drag === null) {
      return;
    }
    const moved = Math.hypot(
      drag.at.x - drag.start.x + drag.grab.x,
      drag.at.y - drag.start.y + drag.grab.y,
    );
    if (moved < 1) {
      this.store.select(drag.id);
    } else {
      this.store.move(drag.id, drag.at);
    }
  }

  protected pickOutput(id: string, event: Event): void {
    event.stopPropagation();
    this.store.pickOutput(id);
  }

  protected pickInput(id: string, pin: number, event: Event): void {
    event.stopPropagation();
    this.store.pickInput(id, pin);
  }

  /** A press on the empty canvas drops the selection and drags the canvas around. */
  protected onBackground(event: PointerEvent): void {
    this.clearSelection();
    this.canvas.startPan(event);
  }

  protected clearSelection(): void {
    this.store.pending.set(null);
    this.store.selection.set(null);
  }

  protected setParam(key: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (!this.store.setParam(key, Number(input.value.replace(',', '.')))) {
      input.value = String(this.store.selectedBlock()?.params[key] ?? '');
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      this.store.deleteSelected();
    } else if (event.key === 'Escape') {
      this.clearSelection();
    }
  }

  protected close(): void {
    const leave =
      !this.store.dirty() ||
      this.document.defaultView?.confirm(
        'Hay cambios sin guardar en el LOGO. ¿Cerrar igualmente?',
      ) === true;
    if (leave) {
      this.store.close();
    }
  }

  protected exportFile(): void {
    const blob = new Blob([this.store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = `programa-${this.store.label()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected chooseFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected importFile(): void {
    const input = this.fileInput().nativeElement;
    const file = input.files?.item(0);
    if (file === null || file === undefined) {
      return;
    }
    void file.text().then((text) => {
      this.store.importJson(text);
      input.value = '';
    });
  }

  private toCanvas(event: PointerEvent): Point | null {
    return toPlate(this.svg().nativeElement, { x: event.clientX, y: event.clientY });
  }
}
