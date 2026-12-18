import { deviceDef } from './catalog';
import { deviceState, withDevice, type SimState } from './sim-state';
import type { Assembly } from './types';

/** Runs one cycle of every device with a program, `dtS` seconds after the last one. */
export function stepDevices(assembly: Assembly, state: SimState, dtS: number): SimState {
  let next = state;
  for (const device of assembly.devices) {
    const step = deviceDef(device.type).step;
    if (step !== undefined) {
      next = withDevice(
        next,
        device.id,
        step(deviceState(next, device.id), device.settings ?? {}, dtS),
      );
    }
  }
  return next;
}

/** The devices with a program whose outputs differ between two states. */
export function outputChanges(assembly: Assembly, before: SimState, after: SimState): string[] {
  return assembly.devices
    .filter((device) => deviceDef(device.type).step !== undefined)
    .filter((device) => {
      const was = deviceState(before, device.id).logo?.outputs ?? [];
      const now = deviceState(after, device.id).logo?.outputs ?? [];
      return was.length !== now.length || was.some((value, index) => value !== now[index]);
    })
    .map((device) => device.id);
}
