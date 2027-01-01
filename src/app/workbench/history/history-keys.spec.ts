import { historyKey } from './history-keys';

const press = (key: string, held: KeyboardEventInit = {}) =>
  historyKey(new KeyboardEvent('keydown', { key, ...held }));

describe('historyKey', () => {
  it('undoes with Ctrl+Z, or Cmd+Z on a Mac, also with capitals on', () => {
    expect(press('z', { ctrlKey: true })).toBe('undo');
    expect(press('z', { metaKey: true })).toBe('undo');
    expect(press('Z', { ctrlKey: true })).toBe('undo');
  });

  it('does it again with Ctrl+Shift+Z or Ctrl+Y', () => {
    expect(press('Z', { ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(press('y', { ctrlKey: true })).toBe('redo');
  });

  it('is nothing else', () => {
    expect(press('z')).toBeNull();
    expect(press('a', { ctrlKey: true })).toBeNull();
    expect(press('z', { ctrlKey: true, altKey: true })).toBeNull();
  });
});
