import { deviceDef } from './catalog';
import type { ActuatorDef, ActuatorKind } from './electrical';
import { deviceState, withDevice, type SimState } from './sim-state';
import type { Assembly } from './types';

/** Pressing or letting go of an actuator of a device. */
export interface Actuation {
  readonly device: string;
  readonly actuator: string;
  readonly action: 'press' | 'release';
}

/**
 * Operates an actuator. Momentary ones act while held; latching ones and levers change on each
 * press. Switching a tripped breaker back on re-arms it. Unknown devices or actuators change nothing.
 */
export function actuate(assembly: Assembly, state: SimState, actuation: Actuation): SimState {
  const found = findActuator(assembly, actuation);
  if (found === null) {
    return state;
  }
  const { actuator, breakerLever } = found;
  const current = deviceState(state, actuation.device);
  const held = current.actuated.includes(actuator.id);
  const next = nextHeld({ kind: actuator.kind, action: actuation.action, held });
  if (next === held) {
    return state;
  }
  const others = next ? groupOf(assembly, actuation.device, actuator) : [];
  const actuated = next
    ? [...current.actuated.filter((id) => !others.includes(id)), actuator.id]
    : current.actuated.filter((id) => id !== actuator.id);
  const rearmed = next && breakerLever === actuator.id;
  return withDevice(state, actuation.device, {
    ...current,
    actuated,
    tripped: current.tripped && !rearmed,
  });
}

function findActuator(
  assembly: Assembly,
  actuation: Actuation,
): { readonly actuator: ActuatorDef; readonly breakerLever: string | undefined } | null {
  const device = assembly.devices.find((candidate) => candidate.id === actuation.device);
  if (device === undefined) {
    return null;
  }
  const def = deviceDef(device.type);
  const actuator = def.actuators?.find((candidate) => candidate.id === actuation.actuator);
  return actuator === undefined ? null : { actuator, breakerLever: def.breaker?.lever };
}

/** The other actuators in the same group as this one, which it lets go of. */
function groupOf(assembly: Assembly, device: string, actuator: ActuatorDef): string[] {
  if (actuator.group === undefined) {
    return [];
  }
  const type = assembly.devices.find((candidate) => candidate.id === device)?.type;
  const all = type === undefined ? [] : (deviceDef(type).actuators ?? []);
  return all
    .filter((other) => other.group === actuator.group && other.id !== actuator.id)
    .map((other) => other.id);
}

/** Momentary actuators follow the finger; the others change on each press and ignore releases. */
function nextHeld(change: {
  readonly kind: ActuatorKind;
  readonly action: Actuation['action'];
  readonly held: boolean;
}): boolean {
  if (change.kind === 'momentary') {
    return change.action === 'press';
  }
  return change.action === 'press' ? !change.held : change.held;
}
