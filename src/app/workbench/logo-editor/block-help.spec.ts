import { BLOCK_SPECS, type BlockKind } from '../../../core';
import { helpOf } from './block-help';
import { BLOCK_NAME } from './logo-texts';

const KINDS = Object.keys(BLOCK_NAME) as BlockKind[];

describe('helpOf', () => {
  it.each(KINDS)(
    'says what %s does, what its letters mean and what each named pin is for',
    (kind) => {
      const help = helpOf(kind);
      expect(help.does).not.toBe('');
      expect(help.sign).not.toBe('');
      const named = BLOCK_SPECS[kind].pins.filter((pin) => !/^\d$/.test(pin));
      expect(help.pins.map((pin) => pin.name)).toEqual(named);
      expect(help.pins.every((pin) => pin.use !== '')).toBe(true);
    },
  );

  it('explains a pin as each block uses it', () => {
    const use = (kind: BlockKind, name: string) =>
      helpOf(kind).pins.find((pin) => pin.name === name)?.use;
    expect(use('on-delay', 'Trg')).not.toBe(use('pulse-relay', 'Trg'));
    expect(use('latch', 'R')).not.toBe(use('counter', 'R'));
  });
});
