import { at, buildPilotCircuit, setup } from './test-panel';

describe('MultimeterStore', () => {
  it('takes the red probe, then the black one, then starts again', () => {
    const { assembly, meter } = setup();
    buildPilotCircuit(assembly);
    meter.toggle();
    expect(meter.active()).toBe(true);
    meter.probe(at('d2:+V1'));
    expect(meter.red()).toEqual(at('d2:+V1'));
    expect(meter.reading()).toBeNull();
    meter.probe(at('d2:+V1'));
    expect(meter.black()).toBeNull();
    meter.probe(at('d2:-V1'));
    expect(meter.black()).toEqual(at('d2:-V1'));
    meter.probe(at('d3:13'));
    expect(meter.red()).toEqual(at('d3:13'));
    expect(meter.black()).toBeNull();
    meter.toggle();
    expect(meter.active()).toBe(false);
    expect(meter.red()).toBeNull();
  });

  it('reads the voltage of the circuit as it is now', () => {
    const { assembly, simulation, meter } = setup();
    buildPilotCircuit(assembly);
    meter.toggle();
    meter.probe(at('d2:+V1'));
    meter.probe(at('d2:-V1'));
    expect(meter.reading()).toEqual({ kind: 'volts', volts: 0, ac: false });
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    expect(meter.reading()).toEqual({ kind: 'volts', volts: 24, ac: false });
  });

  it('measures continuity only without voltage', () => {
    const { assembly, simulation, meter } = setup();
    buildPilotCircuit(assembly);
    meter.toggle();
    meter.setMode('continuity');
    meter.probe(at('d3:13'));
    meter.probe(at('d3:14'));
    expect(meter.reading()).toEqual({ kind: 'continuity', result: 'open' });
    simulation.operate('d3', 'button', 'press');
    expect(meter.reading()).toEqual({ kind: 'continuity', result: 'closed' });
    simulation.togglePower();
    expect(meter.reading()).toEqual({ kind: 'live' });
  });

  it('follows a wire run after the probes were placed, with the power off', () => {
    const { assembly, meter } = setup();
    buildPilotCircuit(assembly);
    meter.toggle();
    meter.setMode('continuity');
    meter.probe(at('d1:1'));
    meter.probe(at('d3:13'));
    expect(meter.reading()).toEqual({ kind: 'continuity', result: 'open' });
    assembly.pickTerminal(at('d1:1'));
    assembly.pickTerminal(at('d3:13'));
    expect(meter.reading()).toEqual({ kind: 'continuity', result: 'closed' });
  });

  it('takes the probe off a device that leaves the panel', () => {
    const { assembly, meter } = setup();
    buildPilotCircuit(assembly);
    meter.toggle();
    meter.probe(at('d3:13'));
    meter.probe(at('d4:X1'));
    assembly.select({ kind: 'device', id: 'd3' });
    assembly.deleteSelected();
    expect(meter.red()).toBeNull();
    expect(meter.black()).toEqual(at('d4:X1'));
    expect(meter.reading()).toBeNull();
  });
});
