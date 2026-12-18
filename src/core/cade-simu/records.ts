import { fail, ok, type Result } from '../types';

/** One record of a CADe_SIMU file: a symbol, a wire or a junction point, with its numeric fields. */
export interface CadRecord {
  readonly code: number;
  readonly label: string;
  /** The names written after the label: the pins, and for some symbols their settings. */
  readonly names: readonly string[];
  /** The numbers after the names. A symbol's origin is at 8 and 9; a wire's ends at 8 to 11. */
  readonly fields: readonly number[];
}

/** Why a file could not be read as a CADe_SIMU schematic. */
export type CadError =
  | { readonly kind: 'not-cade-simu' }
  | { readonly kind: 'malformed' }
  | { readonly kind: 'empty' }
  | { readonly kind: 'unknown-symbol'; readonly code: number; readonly label: string };

const HEADER = 'CADe_SIMU';
const END = '$$$';
/** Fields up to the second end of a wire. */
const MIN_FIELDS = 12;

interface Read {
  readonly record: CadRecord;
  readonly next: number;
  readonly last: boolean;
}

/**
 * Splits a CADe_SIMU V4.2 file into its records. The file is one line of `*`-separated tokens:
 * a header, then for each record an index, `code#label##name#name#…`, and numbers up to one that
 * ends in `#`; the LOGO writes its address after that `#`. The records end with `$$$`, followed by
 * page settings.
 */
export function readRecords(text: string): Result<CadRecord[], CadError> {
  const tokens = text.split('*');
  if (tokens[0] !== HEADER) {
    return fail({ kind: 'not-cade-simu' });
  }
  const records: CadRecord[] = [];
  let at = 1;
  for (;;) {
    const read = readRecord(tokens, at);
    if (read === null) {
      return fail({ kind: 'malformed' });
    }
    records.push(read.record);
    if (read.last) {
      return ok(records);
    }
    at = read.next;
  }
}

function readRecord(tokens: readonly string[], at: number): Read | null {
  const head = readHead(tokens[at + 1]);
  if (head === null) {
    return null;
  }
  const fields: number[] = [];
  for (let index = at + 2; index < tokens.length; index++) {
    const token = tokens[index] ?? '';
    const [number = ''] = token.split('#');
    const value = Number(number.replaceAll('$', ''));
    if (!Number.isFinite(value)) {
      return null;
    }
    fields.push(value);
    const last = token.includes(END);
    if (token.includes('#') || last) {
      const record = { ...head, fields };
      return fields.length < MIN_FIELDS ? null : { record, next: index + 1, last };
    }
  }
  return null;
}

function readHead(token: string | undefined): Omit<CadRecord, 'fields'> | null {
  const parts = token?.split('#') ?? [];
  const code = Number(parts[0]);
  if (parts.length < 2 || parts[0] === '' || !Number.isInteger(code)) {
    return null;
  }
  return {
    code,
    label: parts[1] ?? '',
    names: parts.slice(3).filter((name) => name !== ''),
  };
}
