import { deviceBox, fittedPanel, railBox, CLASS_PANEL, type PanelDef } from './geometry';
import type { AssemblyError } from './assembly';
import { boxesOverlap } from './placement';
import { fail, ok, type Assembly, type Box, type PanelExtra, type Result } from './types';

/** Where an extra goes on the plate, and the rail number it is if it is a rail. */
function placeOf(
  extra: PanelExtra,
  panel: PanelDef,
): { readonly box: Box | null; readonly rail: number } {
  const rail = panel.rails.findIndex((candidate) => candidate.extra === extra);
  const found = panel.rails[rail];
  if (found !== undefined) {
    return { box: railBox(found), rail };
  }
  return { box: panel.ducts.find((duct) => duct.extra === extra) ?? null, rail: -1 };
}

/** Fits an extra rail or duct where it goes on the class panel, if nothing is in the way. */
export function fitExtra(
  assembly: Assembly,
  extra: PanelExtra,
  panel: PanelDef = CLASS_PANEL,
): Result<Assembly, AssemblyError> {
  const extras = assembly.extras ?? [];
  if (extras.includes(extra)) {
    return fail('already-fitted');
  }
  const { box } = placeOf(extra, panel);
  const blocked = assembly.devices.some(
    (device) =>
      device.mount.kind === 'plate' &&
      box !== null &&
      boxesOverlap(box, deviceBox(device, fittedPanel(extras, panel))),
  );
  return blocked ? fail('overlap') : ok({ ...assembly, extras: [...extras, extra] });
}

/** Takes an extra rail or duct off the plate; a rail must be empty first. */
export function removeExtra(
  assembly: Assembly,
  extra: PanelExtra,
  panel: PanelDef = CLASS_PANEL,
): Result<Assembly, AssemblyError> {
  const extras = assembly.extras ?? [];
  if (!extras.includes(extra)) {
    return fail('not-fitted');
  }
  const { rail } = placeOf(extra, panel);
  const used = assembly.devices.some(
    (device) => device.mount.kind === 'rail' && rail >= 0 && device.mount.rail === rail,
  );
  return used
    ? fail('rail-in-use')
    : ok({ ...assembly, extras: extras.filter((other) => other !== extra) });
}

/** Fits an extra if it is not on the plate, or takes it off if it is. */
export function toggleExtra(
  assembly: Assembly,
  extra: PanelExtra,
  panel: PanelDef = CLASS_PANEL,
): Result<Assembly, AssemblyError> {
  return (assembly.extras ?? []).includes(extra)
    ? removeExtra(assembly, extra, panel)
    : fitExtra(assembly, extra, panel);
}
