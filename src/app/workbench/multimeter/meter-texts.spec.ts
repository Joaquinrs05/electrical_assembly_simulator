import {
  breakdownText,
  counted,
  meterHint,
  meterText,
  NO_READING,
  type BreakdownNames,
} from './meter-texts';

const names: BreakdownNames = {
  labelOf: (id) => id.toUpperCase(),
  describe: (ref) => `${ref.device.toUpperCase()}:${ref.terminal}`,
  wireEnds: (id) =>
    id === 'w6'
      ? [
          { device: 'k1', terminal: '14' },
          { device: 'h1', terminal: 'X1' },
        ]
      : null,
  loadKind: (device) => (device === 'k1' ? 'coil' : device === 'b1' ? 'electronics' : 'lamp'),
};

describe('meter texts', () => {
  it('shows volts with their sign and kind, continuity and the live warning', () => {
    expect(meterText(null)).toBe(NO_READING);
    expect(meterText({ kind: 'volts', volts: 230, ac: true })).toBe('230 V~');
    expect(meterText({ kind: 'volts', volts: -24, ac: false })).toBe('−24 V⎓');
    expect(meterText({ kind: 'continuity', result: 'closed' })).toBe('0 Ω · pita');
    expect(meterText({ kind: 'continuity', result: 'open' })).toBe('OL');
    expect(meterText({ kind: 'live' })).toBe('Hay tensión');
  });

  it('explains each reading in a line', () => {
    expect(meterHint(null)).toContain('punta roja');
    expect(meterHint({ kind: 'volts', volts: 0, ac: false })).toBe(
      'No hay tensión entre las puntas.',
    );
    expect(meterHint({ kind: 'volts', volts: 24, ac: false })).toBe(
      'Hay tensión entre las puntas.',
    );
    expect(meterHint({ kind: 'live' })).toContain('Quita la tensión');
    expect(meterHint({ kind: 'continuity', result: 'load' })).toContain('lámpara o una bobina');
  });

  it('names each fault as a teacher would', () => {
    expect(breakdownText({ kind: 'open-wire', wire: 'w6' }, names)).toBe(
      'el cable de K1:14 a H1:X1, cortado por dentro',
    );
    expect(breakdownText({ kind: 'open-wire', wire: 'w9' }, names)).toBe(
      'un cable cortado por dentro',
    );
    expect(breakdownText({ kind: 'open-load', device: 'h1', load: 'X1-X2' }, names)).toBe(
      'la lámpara X1-X2 de H1, fundida',
    );
    expect(breakdownText({ kind: 'open-load', device: 'k1', load: 'A1-A2' }, names)).toBe(
      'la bobina A1-A2 de K1, cortada',
    );
    expect(breakdownText({ kind: 'contact-open', device: 's1', link: ['13', '14'] }, names)).toBe(
      'el contacto 13-14 de S1, que no cierra',
    );
    expect(breakdownText({ kind: 'contact-welded', device: 'k1', link: ['11', '14'] }, names)).toBe(
      'el contacto 11-14 de K1, pegado',
    );
  });

  it('counts in the singular and the plural', () => {
    expect(counted(1, 'medida')).toBe('1 medida');
    expect(counted(0, 'intento')).toBe('0 intentos');
  });
});
