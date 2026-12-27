import { describe, expect, it } from 'vitest';
import { parseAssembly, serializeAssembly } from './serialization';
import { device } from './test-circuits';

describe('parseAssembly: jumpers', () => {
  it('refuses a jumper between things that are not terminal blocks', () => {
    const assembly = {
      devices: [device('K1', 'relay-2co'), device('V1', 'psu-24v')],
      wires: [],
      jumpers: [{ id: 'j1', from: 'K1', to: 'V1' }],
    };
    expect(parseAssembly(serializeAssembly(assembly))).toEqual({
      ok: false,
      error: 'dangling-reference',
    });
  });
});
