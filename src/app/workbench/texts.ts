import type {
  AssemblyError,
  LoadKind,
  ParseError,
  Potential,
  SimEvent,
  TerminalRef,
  WireColor,
} from '../../core';

/** What the user reads when the panel refuses an action. */
export const ASSEMBLY_ERROR_TEXT: Readonly<Record<AssemblyError, string>> = {
  'fixed-device': 'La entrada de red está fija: no se puede mover ni quitar.',
  'wrong-mount': 'Esa pieza no se monta ahí.',
  'out-of-bounds': 'Eso queda fuera del panel.',
  'no-room': 'No cabe en ese carril: deja hueco o usa otro carril.',
  overlap: 'Ahí choca con otra pieza, con un carril o con una canaleta.',
  'unknown-device': 'Esa pieza ya no está en el panel.',
  'unknown-terminal': 'Ese borne no existe.',
  'same-terminal': 'Has pinchado dos veces el mismo borne.',
  'duplicate-wire': 'Ya hay un cable entre esos dos bornes.',
  'unknown-wire': 'Ese cable ya no está.',
  'not-terminal-blocks': 'Los puentes solo unen bornas de paso.',
  'not-adjacent': 'Un puente solo une dos bornas que estén juntas.',
  'duplicate-jumper': 'Esas dos bornas ya tienen un puente.',
  'unknown-jumper': 'Ese puente ya no está.',
  'not-a-timer': 'Solo los temporizados tienen tiempo que ajustar.',
  'not-a-logo': 'Solo un LOGO se puede programar.',
  'delay-out-of-range': 'El tiempo tiene que estar entre 0,1 y 600 segundos.',
  'invalid-label':
    'La etiqueta lleva letras y números, hasta 12; si la pieza hace varios papeles, sepáralos con «/», como P/M.',
  'duplicate-label': 'Esa etiqueta ya la tiene otra pieza.',
  'rail-in-use': 'Hay piezas en esa parte del carril: quítalas o muévelas antes.',
  'too-short': 'Así queda demasiado corto.',
  'unknown-rail': 'Ese carril ya no está.',
  'unknown-duct': 'Esa canaleta ya no está.',
  'plate-full':
    'No queda hueco en la placa: agrándala tirando de su esquina de abajo a la derecha.',
  'duct-size': 'Las canaletas son de 25, 40 o 60 mm.',
  'plate-too-small': 'La placa no puede quedar más pequeña que lo que tiene encima.',
  'plate-size': 'La placa va de 300 × 200 mm a 2000 × 1500 mm.',
};

/** What the user reads when a saved assembly cannot be loaded. */
export const PARSE_ERROR_TEXT: Readonly<Record<ParseError, string>> = {
  'invalid-json': 'El archivo no es un JSON válido.',
  'invalid-shape': 'El archivo no tiene el formato de un montaje.',
  'unsupported-version': 'El archivo es de otra versión del simulador.',
  'unknown-device-type': 'El archivo usa piezas que este simulador no conoce.',
  'dangling-reference': 'El archivo tiene cables o puentes a piezas que no existen.',
};

/** Name and drawing colour of each wire colour. */
export const WIRE_STYLE: Readonly<
  Record<WireColor, { readonly name: string; readonly stroke: string }>
> = {
  black: { name: 'negro', stroke: '#1f1f22' },
  brown: { name: 'marrón', stroke: '#7a4a24' },
  grey: { name: 'gris', stroke: '#8d9196' },
  blue: { name: 'azul claro', stroke: '#3f8fd8' },
  'dark-blue': { name: 'azul oscuro', stroke: '#1c3f94' },
  red: { name: 'rojo', stroke: '#d1342b' },
  white: { name: 'blanco', stroke: '#f4f4f4' },
  'green-yellow': { name: 'verde-amarillo', stroke: '#2f9e44' },
};

/** Colour of each potential in the «ver tensión» view, with its name. */
export const LIVE_STYLE: Readonly<
  Record<Potential, { readonly name: string; readonly stroke: string }>
> = {
  L: { name: 'fase L', stroke: '#ff8a1f' },
  N: { name: 'neutro N', stroke: '#45a0ff' },
  PE: { name: 'tierra PE', stroke: '#3fbf55' },
  '+24': { name: '+24 V', stroke: '#ff3b30' },
  // Violet, not blue: next to the light blue of the neutral, a blue 0 V is easy to take for N.
  '0V': { name: '0 V', stroke: '#a15cff' },
};

const SAMPLE_SIZE = 4;

const BURNT_TEXT: Readonly<Record<LoadKind, string>> = {
  lamp: 'Se ha fundido el piloto',
  coil: 'Se ha quemado la bobina',
  electronics: 'Se ha quemado la electrónica',
};

/** What the user reads when something happens in the circuit. */
export function eventText(
  event: SimEvent,
  labelOf: (device: string) => string,
  describe: (ref: TerminalRef) => string,
): string {
  switch (event.kind) {
    case 'tripped':
      return `Ha saltado ${labelOf(event.device)}: hay un cortocircuito entre ${between(event.between)} (${sample(event.terminals, describe)}).`;
    case 'supply-cut':
      return `Ha saltado la protección del aula: hay un cortocircuito entre ${between(event.between)} antes del magnetotérmico (${sample(event.terminals, describe)}). Quita la tensión y arréglalo.`;
    case 'burnt':
      return `${BURNT_TEXT[event.loadKind]} ${event.load} de ${labelOf(event.device)}: le llegan ${String(event.volts)} V y es de ${String(event.ratedV)} V.`;
    case 'chatter':
      return `${event.devices.map(labelOf).join(', ')} vibra: un contacto corta su propia bobina, así que no para de conectar y desconectar.`;
  }
}

function between(potentials: readonly Potential[]): string {
  const names = potentials.map((potential) => LIVE_STYLE[potential].name);
  const last = names.pop();
  return names.length === 0 ? (last ?? '') : `${names.join(', ')} y ${last ?? ''}`;
}

function sample(terminals: readonly TerminalRef[], describe: (ref: TerminalRef) => string): string {
  const shown = terminals.slice(0, SAMPLE_SIZE).map(describe).join(', ');
  return terminals.length > SAMPLE_SIZE ? `${shown}…` : shown;
}
