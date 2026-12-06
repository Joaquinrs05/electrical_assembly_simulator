import { describe, expect, it } from 'vitest';
import { START_STOP } from './cade-simu/test-cad';
import {
  WORK_ORDER_FORMAT_VERSION,
  parseWorkOrder,
  readWorkOrder,
  serializeWorkOrder,
} from './work-order';

describe('work orders', () => {
  it('reads a schematic into a work order with its circuit', () => {
    const order = readWorkOrder('Marcha-paro', START_STOP);
    expect(order.ok && order.value.name).toBe('Marcha-paro');
    expect(order.ok && order.value.circuit.devices.map((device) => device.name)).toContain('K1');
  });

  it('passes on why a file is not a schematic', () => {
    expect(readWorkOrder('x', 'hello')).toEqual({ ok: false, error: { kind: 'not-cade-simu' } });
  });

  it('saves the open work order with a version and reads it back', () => {
    const saved = { name: 'Marcha-paro', cad: START_STOP, mode: 'exam' as const };
    const text = serializeWorkOrder(saved);
    expect(JSON.parse(text)).toMatchObject({ version: WORK_ORDER_FORMAT_VERSION });
    expect(parseWorkOrder(text)).toEqual(saved);
  });

  it('ignores saved work orders it cannot read', () => {
    for (const text of [
      'not json',
      '[]',
      '{"version":99,"name":"a","cad":"b","mode":"exam"}',
      '{"version":1,"name":"a","cad":"b","mode":"party"}',
      '{"version":1,"name":3,"cad":"b","mode":"exam"}',
    ]) {
      expect(parseWorkOrder(text)).toBeNull();
    }
  });
});
