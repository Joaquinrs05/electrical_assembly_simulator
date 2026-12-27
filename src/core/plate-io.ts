import { CLASS_PANEL } from './geometry';
import type { Box, PlateLayout, Rail } from './types';

type Fields = Readonly<Record<string, unknown>>;

/** The first version that lists the extras fitted on the plate. */
const EXTRAS_LISTED = 5;
/** The first version that saves the plate the user laid out. */
const LAYOUT_SAVED = 8;

/**
 * The rail and duct the user could fit on the class panel up to version 7. A saved panel that
 * had them fitted becomes the class panel with them added.
 */
const OLD_EXTRAS = ['lower-rail', 'second-duct'] as const;
type OldExtra = (typeof OLD_EXTRAS)[number];
const LOWER_RAIL: Rail = { x: 40, y: 400, length: 520 };
const SECOND_DUCT: Box = { x: 20, y: 335, width: 760, height: 40 };

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The plate a saved assembly is built on: `undefined` for the class panel as it comes, or `null`
 * if what is saved is not a plate. Version 8 saves it; versions 5 to 7 list the extras fitted on
 * the class panel; before, every rail was on it, and a panel keeps the lower rail if devices are
 * on it. A panel of version 8 or later with devices on a rail it does not list lost its plate to a
 * fault fixed since, so it is given the lower rail the same way.
 */
export function readPlate(
  root: Fields,
  devices: readonly unknown[],
): PlateLayout | undefined | null {
  const version = root['version'];
  const since = (first: number): boolean => typeof version === 'number' && version >= first;
  if (since(LAYOUT_SAVED) && root['layout'] !== undefined) {
    return readLayout(root['layout']);
  }
  if (since(EXTRAS_LISTED) && !since(LAYOUT_SAVED)) {
    const listed = root['extras'] ?? [];
    return Array.isArray(listed) && listed.every(isOldExtra) ? withExtras(listed) : null;
  }
  return withExtras(usesLowerRail(devices) ? ['lower-rail'] : []);
}

function isOldExtra(value: unknown): value is OldExtra {
  return OLD_EXTRAS.some((extra) => extra === value);
}

function usesLowerRail(devices: readonly unknown[]): boolean {
  return devices.some((value) => {
    const mount = isFields(value) ? value['mount'] : undefined;
    return isFields(mount) && mount['rail'] === 1;
  });
}

function withExtras(extras: readonly OldExtra[]): PlateLayout | undefined {
  if (extras.length === 0) {
    return undefined;
  }
  const { width, height } = CLASS_PANEL;
  const rails = extras.includes('lower-rail') ? [LOWER_RAIL] : [];
  const ducts = extras.includes('second-duct') ? [SECOND_DUCT] : [];
  return {
    width,
    height,
    rails: [...CLASS_PANEL.rails, ...rails],
    ducts: [...CLASS_PANEL.ducts, ...ducts],
  };
}

function readLayout(value: unknown): PlateLayout | null {
  if (!isFields(value)) {
    return null;
  }
  const { width, height, rails, ducts } = value;
  if (!isSize(width) || !isSize(height) || !Array.isArray(rails) || !Array.isArray(ducts)) {
    return null;
  }
  const readRails = rails.map(readRail);
  const readDucts = ducts.map(readDuct);
  if (readRails.includes(null) || readDucts.includes(null)) {
    return null;
  }
  return {
    width,
    height,
    rails: readRails.filter((rail) => rail !== null),
    ducts: readDucts.filter((duct) => duct !== null),
  };
}

function readRail(value: unknown): Rail | null {
  if (!isFields(value)) {
    return null;
  }
  const { x, y, length } = value;
  return isNumber(x) && isNumber(y) && isSize(length) ? { x, y, length } : null;
}

function readDuct(value: unknown): Box | null {
  if (!isFields(value)) {
    return null;
  }
  const { x, y, width, height } = value;
  return isNumber(x) && isNumber(y) && isSize(width) && isSize(height)
    ? { x, y, width, height }
    : null;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isSize(value: unknown): value is number {
  return isNumber(value) && value > 0;
}
