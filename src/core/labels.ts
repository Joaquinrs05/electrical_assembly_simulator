/** Longest label a device can carry, so it fits on its tag. */
export const MAX_LABEL_LENGTH = 12;

/** One name: letters or digits at both ends, and dots, dashes or underscores in between. */
const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N}._-]*[\p{L}\p{N}])?$/u;

/**
 * A name as the schematic and the panel compare it: CADe_SIMU writes −K1 where the panel says K1,
 * and case does not matter.
 */
export function normalName(name: string): string {
  return name.trim().replace(/^-+/, '').toUpperCase();
}

/**
 * The names a label stands for. One device can play several parts of a schematic, like the stop
 * and start buttons of the station (P/M) or the two lights of a double pilot (L1/L2).
 */
export function labelNames(label: string): string[] {
  return label
    .split('/')
    .map(normalName)
    .filter((name) => name.length > 0);
}

/** Whether two names are the same once written the same way. */
export function sameName(a: string, b: string): boolean {
  return normalName(a) === normalName(b);
}

/** Whether a label can be given to a device: one or more names separated by «/», none repeated. */
export function isValidLabel(label: string): boolean {
  const names = label.split('/');
  return (
    label.length <= MAX_LABEL_LENGTH &&
    names.every((name) => NAME.test(name)) &&
    new Set(names.map(normalName)).size === names.length
  );
}
