import { BLOCK_SPECS, blockName, isAnalogPin, type Block } from '../../../core';
import { blockSize, inputPin, isConnector, linkPath, outputPin } from './block-geometry';
import { BLOCK_SYMBOL, NEGATED } from './logo-texts';
import type { EditorSelection } from './logo-editor-store';
import { paramsText, readingText } from './param-texts';

/** What the canvas shows besides the program itself. */
export interface CanvasState {
  readonly selection: EditorSelection;
  /** The block whose output was picked. */
  readonly pending: string | null;
  readonly values: ReadonlyMap<string, boolean>;
  readonly numbers: ReadonlyMap<string, number>;
}

/** The blocks of a program, ready to draw. */
export function blockViews(blocks: readonly Block[], state: CanvasState) {
  const { selection, pending, values, numbers } = state;
  return blocks.map((block) => {
    const spec = BLOCK_SPECS[block.kind];
    const reading = numbers.get(block.id);
    const { width, height } = blockSize(block.kind);
    const named = spec.pins.some((label) => label.length > 1);
    return {
      block,
      width,
      height,
      /** Moved aside from the names of the pins. */
      symbolX: width / 2 + (named ? 2 : 0),
      name: blockName(block),
      symbol: BLOCK_SYMBOL[block.kind],
      negated: NEGATED.includes(block.kind),
      io: isConnector(block.kind),
      pins: spec.pins.map((label, index) => ({
        index,
        label,
        /** Numbered pins, as those of a gate, are drawn without their name. */
        named: !/^\d$/.test(label),
        analog: isAnalogPin(block.kind, index),
        y: inputPin(block, index).y - block.at.y,
      })),
      out: spec.out,
      params: paramsText(block),
      on: values.get(block.id) === true,
      reading: reading === undefined ? null : readingText(block, reading),
      selected: selection?.kind === 'block' && selection.id === block.id,
      pending: pending === block.id,
    };
  });
}

/** The joins between the blocks, ready to draw. */
export function linkViews(
  blocks: readonly Block[],
  state: Pick<CanvasState, 'selection' | 'values'>,
) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const { selection, values } = state;
  return blocks.flatMap((block) =>
    block.inputs.flatMap((source, pin) => {
      const from = source === null ? undefined : byId.get(source);
      if (from === undefined) {
        return [];
      }
      return [
        {
          key: `${block.id}:${String(pin)}`,
          d: linkPath(outputPin(from), inputPin(block, pin)),
          on: values.get(from.id) === true,
          analog: BLOCK_SPECS[from.kind].out === 'analog',
          selected:
            selection?.kind === 'link' && selection.to === block.id && selection.pin === pin,
        },
      ];
    }),
  );
}
