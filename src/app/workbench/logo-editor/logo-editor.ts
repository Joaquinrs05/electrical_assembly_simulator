import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { blockName, type Block, type BlockKind, type Point } from '../../../core';
import { downloadJson, readChosen } from '../files';
import { toPlate } from '../panel/view';
import { canvasBox } from './block-geometry';
import { helpOf } from './block-help';
import { blockViews, linkViews } from './block-views';
import { CanvasView } from './canvas-view';
import { LogoEditorStore } from './logo-editor-store';
import { LogoParamsComponent } from './logo-params';
import { LogoTestComponent } from './logo-test';
import { BLOCK_NAME, PALETTE } from './logo-texts';

interface Drag {
  readonly id: string;
  readonly grab: Point;
  readonly start: Point;
  readonly at: Point;
}

/** Opens the dialog above everything else: the browser keeps the focus inside it. */
function openModal(dialog: HTMLDialogElement): void {
  // jsdom does not have showModal.
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

/** Closing it, not just removing it, gives the focus back to what had it. */
function closeModal(dialog: HTMLDialogElement): void {
  if (typeof dialog.close === 'function') {
    dialog.close();
  }
}

/** A search box with something written, which Escape empties. */
function isFilledSearch(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === 'search' && target.value !== '';
}

/** A name without capitals or accents, to search for it. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/**
 * The LOGO program editor, drawn like LOGO!Soft: a palette of blocks, a canvas where blocks are
 * moved and joined output to input, the parameters of the selected block, and a test mode with
 * the inputs switched by hand. The program is edited by the store; this only draws it.
 */
@Component({
  selector: 'app-logo-editor',
  imports: [LogoParamsComponent, LogoTestComponent],
  templateUrl: './logo-editor.html',
  styleUrl: './logo-editor.scss',
  host: {
    '(window:keydown)': 'onKey($event)',
    '(window:pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'onPointerUp($event)',
    '(window:pointercancel)': 'onPointerCancel($event)',
    '(window:beforeunload)': 'onLeave($event)',
  },
})
export class LogoEditorComponent {
  protected readonly store = inject(LogoEditorStore);
  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly sheet = viewChild.required<ElementRef<SVGGElement>>('sheet');
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private readonly drag = signal<Drag | null>(null);

  protected readonly names = BLOCK_NAME;
  protected readonly helpOf = helpOf;
  protected readonly search = signal('');
  /** On a phone the palette covers the canvas while a block is chosen. */
  protected readonly paletteOpen = signal(false);

  /** The groups of blocks; while searching, only what matches, unfolded. */
  protected readonly palette = computed(() => {
    const wanted = plain(this.search().trim());
    return PALETTE.map(({ group, kinds, folded }) => ({
      group,
      kinds: kinds.filter((kind) => plain(BLOCK_NAME[kind]).includes(wanted)),
      open: wanted !== '' || folded !== true,
    })).filter((group) => group.kinds.length > 0);
  });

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

  /** The canvas in screen pixels; CSS stretches it to fill the visible area. */
  protected readonly box = computed(() => {
    const box = canvasBox({ blocks: this.shown() });
    const zoom = this.canvas.zoom();
    return { width: box.width * zoom, height: box.height * zoom, zoom };
  });

  protected readonly blocks = computed(() =>
    blockViews(this.shown(), {
      selection: this.store.selection(),
      pending: this.store.pending(),
      values: this.store.bench.values(),
      numbers: this.store.bench.numbers(),
    }),
  );

  protected readonly links = computed(() =>
    linkViews(this.shown(), {
      selection: this.store.selection(),
      values: this.store.bench.values(),
    }),
  );

  protected readonly selectedName = computed(() => {
    const block = this.store.selectedBlock();
    return block === null ? '' : blockName(block);
  });

  constructor() {
    // Captured, because blocks and pins keep their presses to themselves.
    afterNextRender(() => {
      openModal(this.dialog().nativeElement);
      this.area().nativeElement.addEventListener('pointerdown', this.onFingerDown.bind(this), {
        capture: true,
      });
    });
  }

  protected add(kind: BlockKind): void {
    this.store.add(kind);
    this.paletteOpen.set(false);
  }

  protected find(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.search.set(event.target.value);
    }
  }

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
    if (this.canvas.moveFinger(event) || this.canvas.movePan(event)) {
      return;
    }
    const drag = this.drag();
    const point = drag === null ? null : this.toCanvas(event);
    if (drag !== null && point !== null) {
      this.drag.set({ ...drag, at: { x: point.x - drag.grab.x, y: point.y - drag.grab.y } });
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    this.canvas.liftFinger(event);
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

  /** The system took the finger away: the block being dragged goes back. */
  protected onPointerCancel(event: PointerEvent): void {
    this.canvas.liftFinger(event);
    this.canvas.endPan();
    this.drag.set(null);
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

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.onEscape(event);
      return;
    }
    const target = event.target;
    if (target instanceof Element && target.matches('input, select, textarea')) {
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      this.store.deleteSelected();
    }
  }

  /** The back gesture of a phone, which asks the dialog to close. */
  protected onBack(event: Event): void {
    // A file picker that is cancelled sends the same event up from its input.
    if (event.target === event.currentTarget) {
      event.preventDefault();
      this.letGo();
    }
  }

  /** The browser may close the dialog all the same, as on a second back gesture. */
  protected onClosed(): void {
    if (this.store.isOpen()) {
      openModal(this.dialog().nativeElement);
    }
  }

  /** The browser asks before the tab is closed or reloaded with changes that would be lost. */
  protected onLeave(event: BeforeUnloadEvent): void {
    if (this.store.dirty()) {
      event.preventDefault();
    }
  }

  protected close(): void {
    const leave =
      !this.store.dirty() ||
      this.document.defaultView?.confirm(
        'Hay cambios sin guardar en el LOGO. ¿Cerrar igualmente?',
      ) === true;
    if (leave) {
      closeModal(this.dialog().nativeElement);
      this.store.close();
    }
  }

  protected exportFile(): void {
    downloadJson(this.document, `programa-${this.store.label()}.json`, this.store.exportJson());
  }

  protected chooseFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected importFile(): void {
    void readChosen(this.fileInput().nativeElement).then(
      (file) => {
        if (file !== null && this.mayReplace()) {
          this.store.importJson(new TextDecoder().decode(file.bytes));
        }
      },
      () => {
        this.store.message.set('No se ha podido leer el archivo.');
      },
    );
  }

  /** Whether an imported program may take the place of the one being edited. */
  private mayReplace(): boolean {
    return (
      this.store.program().blocks.length === 0 ||
      this.document.defaultView?.confirm(
        '¿Importar el programa? Sustituye al que estás editando.',
      ) === true
    );
  }

  private onEscape(event: KeyboardEvent): void {
    if (!isFilledSearch(event.target)) {
      // Left to itself, Chrome closes the dialog on a second press, whatever `cancel` says.
      event.preventDefault();
      this.letGo();
    }
  }

  /** Lets go of what is held before leaving. */
  private letGo(): void {
    if (this.store.selection() === null && this.store.pending() === null) {
      this.close();
    } else {
      this.clearSelection();
    }
  }

  /** A second finger starts a pinch, and leaves the block the first was dragging where it was. */
  private onFingerDown(event: PointerEvent): void {
    if (this.canvas.pressFinger(event)) {
      event.stopPropagation();
      this.drag.set(null);
    }
  }

  private toCanvas(event: PointerEvent): Point | null {
    return toPlate(this.sheet().nativeElement, { x: event.clientX, y: event.clientY });
  }
}
