import { describe, expect, it } from 'vitest';
import {
  EMPTY_ASSEMBLY,
  addDevice,
  addJumper,
  addWire,
  moveDevice,
  removeDevice,
  removeJumper,
  removeWire,
  renameDevice,
  setDelay,
  setTimerMode,
} from './assembly';
import { panelOf } from './geometry';
import { addRail } from './layout';
import { parseAssembly, serializeAssembly } from './serialization';
import type { Assembly, DeviceType, Mount, Result, TerminalRef } from './types';

function onRail(rail: number, x: number): Mount {
  return { kind: 'rail', rail, x };
}

function ref(device: string, terminal: string): TerminalRef {
  return { device, terminal };
}

function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

function place(assembly: Assembly, type: DeviceType, at: Mount): Assembly {
  return unwrap(addDevice(assembly, { type, at })).assembly;
}

/** A second rail, two neighbouring blocks on it with a jumper and a wire, and a timer. */
function laidOut(): Assembly {
  const twoRails = unwrap(addRail(EMPTY_ASSEMBLY)).assembly;
  const first = place(twoRails, 'terminal-block', onRail(1, 0));
  const second = place(first, 'terminal-block', onRail(1, 6.2));
  const timed = place(second, 'timer', onRail(0, 0));
  const jumped = unwrap(addJumper(timed, 'd1', 'd2')).assembly;
  return unwrap(addWire(jumped, ref('d1', '1'), ref('d2', '1'), 'black')).assembly;
}

describe('the plate the user laid out', () => {
  it('survives deleting a device, so the panel can still be read', () => {
    const twoRails = unwrap(addRail(EMPTY_ASSEMBLY)).assembly;
    const lower = place(twoRails, 'nd9', onRail(1, 0));
    const both = place(lower, 'nd9', onRail(0, 0));
    const left = unwrap(removeDevice(both, 'd2'));
    expect(panelOf(left).rails).toHaveLength(2);
    expect(parseAssembly(serializeAssembly(left))).toEqual({ ok: true, value: left });
  });

  const edits: (readonly [string, (assembly: Assembly) => Assembly])[] = [
    ['addDevice', (a) => place(a, 'nd9', onRail(0, 100))],
    ['moveDevice', (a) => unwrap(moveDevice(a, 'd3', onRail(0, 100)))],
    ['removeDevice', (a) => unwrap(removeDevice(a, 'd3'))],
    ['addWire', (a) => unwrap(addWire(a, ref('d1', '2'), ref('d2', '2'), 'blue')).assembly],
    ['removeWire', (a) => unwrap(removeWire(a, 'w1'))],
    ['addJumper', (a) => unwrap(addJumper(unwrap(removeJumper(a, 'j1')), 'd1', 'd2')).assembly],
    ['removeJumper', (a) => unwrap(removeJumper(a, 'j1'))],
    ['setDelay', (a) => unwrap(setDelay(a, 'd3', 5))],
    ['setTimerMode', (a) => unwrap(setTimerMode(a, 'd3', 'off-delay'))],
    ['renameDevice', (a) => unwrap(renameDevice(a, 'd3', 'KT9'))],
  ];

  it.each(edits)('stays the same after %s', (_name, edit) => {
    const assembly = laidOut();
    expect(assembly.layout).toBeDefined();
    expect(edit(assembly).layout).toEqual(assembly.layout);
  });
});
