import type { CircuitDevice } from '../cade-simu/circuit';
import type { TimerMode } from '../electrical';

/** The function a schematic's timer is drawn with, or `null` if the device is not a timer. */
export function modeWanted(device: CircuitDevice): TimerMode | null {
  if (device.kind === 'timer-on') {
    return 'on-delay';
  }
  return device.kind === 'timer-off' ? 'off-delay' : null;
}
