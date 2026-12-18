import type { AssemblyError } from '../assembly';
import { deviceDef } from '../catalog';
import { fail, ok, type Assembly, type Result } from '../types';
import type { LogoProgram } from './program';

/** Whether a placed device runs a program, like a LOGO. */
export function isProgrammable(assembly: Assembly, id: string): boolean {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  return device !== undefined && deviceDef(device.type).step !== undefined;
}

/** Loads a program into a LOGO of the panel, in place of the one it had. */
export function loadProgram(
  assembly: Assembly,
  id: string,
  program: LogoProgram,
): Result<Assembly, AssemblyError> {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    return fail('unknown-device');
  }
  if (!isProgrammable(assembly, id)) {
    return fail('not-a-logo');
  }
  const devices = assembly.devices.map((other) =>
    other.id === id ? { ...other, settings: { ...other.settings, program } } : other,
  );
  return ok({ ...assembly, devices });
}

/** The program of a LOGO of the panel; empty if it has none yet. */
export function programOf(assembly: Assembly, id: string): LogoProgram {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  return device?.settings?.program ?? { blocks: [] };
}
