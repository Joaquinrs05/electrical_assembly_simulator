import type { AssemblyError, ParseError, WireColor } from '../../core';

/** What the user reads when the panel refuses an action. */
export const ASSEMBLY_ERROR_TEXT: Readonly<Record<AssemblyError, string>> = {
  'fixed-device': 'La entrada de red está fija: no se puede mover ni quitar.',
  'wrong-mount': 'Esa pieza no se monta ahí.',
  'out-of-bounds': 'Eso queda fuera del panel.',
  'no-room': 'No cabe en ese carril: deja hueco o usa el otro carril.',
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
