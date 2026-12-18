import { describe, expect, it } from 'vitest';
import type { CircuitDevice } from '../cade-simu/circuit';
import { modeWanted } from './modes';

function drawn(kind: CircuitDevice['kind']): CircuitDevice {
  return {
    name: 'X',
    label: '-X',
    kind,
    types: [],
    delayS: null,
    added: false,
    sharedCommon: false,
    elements: [],
  };
}

describe('modeWanted', () => {
  it('reads the function a timer is drawn with, and none for other devices', () => {
    expect(modeWanted(drawn('timer-on'))).toBe('on-delay');
    expect(modeWanted(drawn('timer-off'))).toBe('off-delay');
    expect(modeWanted(drawn('relay'))).toBeNull();
  });
});
