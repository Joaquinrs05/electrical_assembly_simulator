import type { ActuatorDef, DeviceState, Link, LoadDef, LogoRun } from '../electrical';
import { EMPTY_MEMORY, NO_INPUTS, messagesOf, scan, type LogoInputs } from '../logo/scan';
import { CURSOR_ARROWS, EMPTY_PROGRAM, IO_COUNT } from '../logo/program';
import type { DeviceSettings, DeviceType } from '../types';
import { modularTerminals, type DeviceDef } from './device-def';

/** Four modules wide, like the LOGO! 8 base modules. */
const SIZE = { width: 72, height: 90 };
const INPUTS = Array.from({ length: IO_COUNT.input }, (_, index) => `I${String(index + 1)}`);
const OUTPUTS = Array.from({ length: IO_COUNT.output }, (_, index) => `Q${String(index + 1)}`);
/** Each output is a relay contact between its terminals 1 and 2, like Q1.1 and Q1.2. */
const CONTACTS: readonly Link[] = OUTPUTS.map((q) => [`${q}.1`, `${q}.2`] as const);
const OFF: LogoRun = {
  memory: EMPTY_MEMORY,
  inputs: INPUTS.map(() => false),
  outputs: OUTPUTS.map(() => false),
  messages: [],
};
const CURSORS = CURSOR_ARROWS.map((_, index) => `C${String(index + 1)}`);
/** The keys of its front: the cursor keys, which a program can read, and OK, which takes messages off. */
const KEYS: readonly ActuatorDef[] = [...CURSORS, 'OK'].map((id, index) => ({
  id,
  kind: 'momentary',
  name: `Tecla ${CURSOR_ARROWS[index] ?? 'OK'}`,
}));
/** The highest an analog input reads: 10 V, or anything over it. */
const FULL_SCALE = 1000;

interface Supply {
  /** The two supply terminals, the second also the reference of the inputs. */
  readonly plus: string;
  readonly minus: string;
  readonly volts: number;
  /** The lowest voltage an input reads as 1. */
  readonly inputMinV: number;
  /** The inputs that are also analog, in the order AI1, AI2… */
  readonly analog: readonly string[];
}

/** What reaches the LOGO from its terminals and its keys. The panel's 24 V is over full scale. */
function inputsOf(state: DeviceState, supply: Supply): LogoInputs {
  const live = (input: string): boolean => state.energized.includes(input);
  const pressed = (key: string): boolean => state.actuated.includes(key);
  return {
    ...NO_INPUTS,
    digital: INPUTS.map(live),
    analog: supply.analog.map((input) => (live(input) ? FULL_SCALE : 0)),
    cursor: CURSORS.map(pressed),
    ok: pressed('OK'),
  };
}

/**
 * Runs one cycle of the program while the LOGO is powered: it reads each input that gets its
 * voltage, works the program out and sets its relays. Unpowered, it forgets everything.
 */
function stepOf(supply: Supply) {
  const powerLoad = `${supply.plus}-${supply.minus}`;
  return (state: DeviceState, settings: DeviceSettings, dtS: number): DeviceState => {
    if (!state.energized.includes(powerLoad)) {
      return state.logo === undefined ? state : { ...state, logo: undefined };
    }
    const run = state.logo ?? OFF;
    const inputs = inputsOf(state, supply);
    const program = settings.program ?? EMPTY_PROGRAM;
    const { memory, outputs } = scan(program, inputs, run.memory, dtS);
    const messages = messagesOf(program, memory);
    return { ...state, logo: { memory, inputs: inputs.digital, outputs, messages } };
  };
}

function loadsOf(supply: Supply): LoadDef[] {
  const power: LoadDef = {
    id: `${supply.plus}-${supply.minus}`,
    kind: 'electronics',
    a: supply.plus,
    b: supply.minus,
    ratedV: supply.volts,
  };
  const inputs = INPUTS.map((input): LoadDef => ({
    id: input,
    kind: 'electronics',
    a: input,
    b: supply.minus,
    ratedV: supply.volts,
    minV: supply.inputMinV,
  }));
  return [power, ...inputs];
}

function logo(
  type: DeviceType,
  details: { readonly name: string; readonly model: string; readonly supply: Supply },
): DeviceDef {
  const { supply } = details;
  return {
    type,
    name: details.name,
    model: details.model,
    labelPrefix: 'U',
    mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
    ...SIZE,
    terminals: modularTerminals(SIZE, [supply.plus, supply.minus, ...INPUTS], CONTACTS.flat()),
    numbering: {
      source: `Siemens LOGO! 8 manual: ${supply.plus} and ${supply.minus} supply, inputs I1-I8, relay outputs Q1-Q4 between their terminals 1 and 2. Which LOGO the class panel has is not known yet.`,
      verified: false,
    },
    actuators: KEYS,
    loads: loadsOf(supply),
    links: (state) => CONTACTS.filter((_, index) => state.logo?.outputs[index] === true),
    step: stepOf(supply),
  };
}

/** The LOGO! 230RCE: fed with 230 V on L1 and N, its inputs read 230 V. It is how CADe_SIMU draws it. */
export const LOGO_230RCE = logo('logo-230rce', {
  name: 'LOGO! 230RCE',
  model: 'Siemens LOGO! 8 230RCE, 115/230 V, 8 ED, 4 relés',
  supply: { plus: 'L1', minus: 'N', volts: 230, inputMinV: 79, analog: [] },
});

/** The LOGO! 12/24RCE: fed with 24 V DC on L+ and M from the power supply, its inputs read 24 V. */
export const LOGO_12_24RCE = logo('logo-12-24rce', {
  name: 'LOGO! 12/24RCE',
  model: 'Siemens LOGO! 8 12/24RCE, 12/24 V DC, 8 ED, 4 relés',
  supply: { plus: 'L+', minus: 'M', volts: 24, inputMinV: 8, analog: ['I7', 'I8', 'I1', 'I2'] },
});
