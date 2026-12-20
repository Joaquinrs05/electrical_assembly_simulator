import { withPoint, type Block, type BlockKind } from '../../../core';

/** What each parameter is called, after LOGO!Soft. */
const LABELS: Readonly<Record<string, string>> = {
  number: 'Número',
  bit: 'Bit (1 a 8)',
  byte: 'Dirección en la memoria VM (byte)',
  vbit: 'Bit del byte (0 a 7)',
  delayS: 'Tiempo T (s)',
  onS: 'Tiempo TH (s)',
  offS: 'Tiempo TL (s)',
  permanentS: 'Pulsación para luz permanente TL (s)',
  warnS: 'Aviso previo T! (s antes del final)',
  warnOffS: 'Duración del aviso T!L (s)',
  pulses: 'Número de impulsos N',
  days1: 'Leva 1',
  on1: 'On',
  off1: 'Off',
  days2: 'Leva 2',
  on2: 'On',
  off2: 'Off',
  days3: 'Leva 3',
  on3: 'On',
  off3: 'Off',
  pulse: 'Impulso (un solo ciclo)',
  onDate: 'On (a las 00:00)',
  offDate: 'Off (a las 00:00)',
  yearly: 'Cada año',
  monthly: 'Cada mes',
  longitude: 'Longitud (°, este positivo)',
  latitude: 'Latitud (°, norte positivo)',
  zone: 'Zona horaria (h)',
  sunriseMin: 'Desfase respecto al amanecer (min)',
  sunsetMin: 'Desfase respecto al anochecer (min)',
  base: 'Base de tiempo TB',
  on: 'Umbral de conexión (On)',
  off: 'Umbral de desconexión (Off)',
  start: 'Valor inicial (Start)',
  intervalMin: 'Intervalo de mantenimiento MI (min)',
  totalMin: 'Horas ya acumuladas OT (min)',
  resetOnEnable: 'Q→0 también al quitar En (R+En)',
  onFrequency: 'Umbral On (impulsos)',
  offFrequency: 'Umbral Off (impulsos)',
  gateS: 'Tiempo de puerta G_T (s)',
  v1: 'V1',
  v2: 'V2',
  v3: 'V3',
  v4: 'V4',
  op1: 'Operador 1',
  op2: 'Operador 2',
  op3: 'Operador 3',
  priority1: 'Prioridad 1',
  priority2: 'Prioridad 2',
  priority3: 'Prioridad 3',
  hold: 'Guardar el último valor al quitar En',
  gain: 'Ganancia (Gain)',
  rampGain: 'Ganancia (Gain)',
  offset: 'Offset',
  onLevel: 'Umbral On',
  offLevel: 'Umbral Off',
  delta: 'Diferencia Δ (Off = On + Δ)',
  above: 'Umbral 1: por encima',
  below: 'Umbral 2: por debajo',
  point: 'Decimales al mostrarlo',
  level1: 'Nivel L1',
  level2: 'Nivel L2',
  maxLevel: 'Nivel máximo (MaxL)',
  startStop: 'Nivel de arranque y parada (StSp)',
  rate: 'Velocidad (por segundo)',
  setPoint: 'Consigna SP',
  manual: 'Valor en manual Mq',
  kc: 'Ganancia del regulador KC',
  integralS: 'Tiempo integral TI (s)',
  direction: 'Sentido (Dir)',
  rangeMin: 'Mínimo del rango',
  rangeMax: 'Máximo del rango',
  periodS: 'Periodo T (s)',
  samples: 'Número de muestras SN',
  mode: 'Modo',
  resetExtremes: 'Borrar al quitar En',
  averageS: 'Tiempo de muestreo ST (s)',
  sampleCount: 'Número de muestras SN',
  messagePriority: 'Prioridad',
  acknowledge: 'Acusar con OK (Quit)',
  closed: 'Interruptor cerrado (Switch)',
  zeroDivision: 'Detectar división por cero',
  overflow: 'Detectar desbordamiento',
  autoReset: 'Borrarse solo (Auto Rst)',
  resolution: 'Resolución (Res)',
  source: 'Instrucción aritmética que vigila',
  log1: 'Dato 1',
  log2: 'Dato 2',
  log3: 'Dato 3',
  log4: 'Dato 4',
};

export function paramLabel(kind: BlockKind, key: string): string {
  if (kind === 'shift-register' && key === 'number') {
    return 'Registro (1 a 4)';
  }
  return LABELS[key] ?? key;
}

const OPERATORS: Readonly<Record<string, string>> = { 0: '+', 1: '−', 2: '×', 3: '÷' };
const PRIORITIES: Readonly<Record<string, string>> = { 3: 'Alta', 2: 'Media', 1: 'Baja' };
const BASES: Readonly<Record<string, string>> = { 0: '10 ms', 1: 's', 2: 'm', 3: 'h' };

const OPTIONS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  op1: OPERATORS,
  op2: OPERATORS,
  op3: OPERATORS,
  priority1: PRIORITIES,
  priority2: PRIORITIES,
  priority3: PRIORITIES,
  base: BASES,
  direction: { 1: '+ (PV bajo: AQ sube)', '-1': '− (PV bajo: AQ baja)' },
  mode: { 0: '0: mínimo', 1: '1: máximo', 2: '2: con S1', 3: '3: valor actual' },
};

/** What one of the values of a parameter that is chosen from a list is called. */
export function optionText(key: string, value: number): string {
  return OPTIONS[key]?.[String(value)] ?? String(value);
}

export const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

/** A number as the user writes it, with a comma. */
export function decimal(value: number): string {
  return String(value).replace('.', ',');
}

const two = (value: number): string => String(value).padStart(2, '0');

/** A time of day from its minutes after midnight, like 08:30; nothing for −1, none. */
export function timeOfDay(minutes: number): string {
  return minutes < 0 ? '' : `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** A date yyyymmdd as 2026-12-20. */
export function isoDate(date: number): string {
  return `${String(Math.floor(date / 10_000))}-${two(Math.floor(date / 100) % 100)}-${two(date % 100)}`;
}

/** A time in seconds, like 7,5 s, 1:30 min or 2:00 h. */
export function duration(seconds: number): string {
  if (seconds < 60) {
    return `${decimal(seconds)} s`;
  }
  const whole = Math.round(seconds);
  return whole < 3600
    ? `${String(Math.floor(whole / 60))}:${two(whole % 60)} min`
    : `${String(Math.floor(whole / 3600))}:${two(Math.floor(whole / 60) % 60)} h`;
}

type Show = (key: string) => string;

/** What is written under each kind of block; the kinds that say nothing are left out. */
const SUMMARY: Readonly<
  Partial<Record<BlockKind, (time: Show, value: Show, params: Block['params']) => string>>
> = {
  'on-delay': (time) => time('delayS'),
  'off-delay': (time) => time('delayS'),
  'on-off-delay': (time) => `${time('onS')} / ${time('offS')}`,
  'retentive-on-delay': (time) => time('delayS'),
  wiping: (time) => time('delayS'),
  'edge-wiping': (time, value) => `TL ${time('offS')} / TH ${time('onS')} ×${value('pulses')}`,
  'pulse-generator': (time) => `${time('onS')} / ${time('offS')}`,
  random: (time) => `${time('onS')} / ${time('offS')}`,
  'stair-light': (time) => time('delayS'),
  'dual-switch': (time) => `${time('delayS')} / fija ${time('permanentS')}`,
  weekly: (_, __, params) => cams(params),
  yearly: (_, __, params) =>
    `${isoDate(params['onDate'] ?? 0)} a ${isoDate(params['offDate'] ?? 0)}`,
  astro: (_, value) => `${value('latitude')}°, ${value('longitude')}°`,
  stopwatch: (_, __, params) => `TB = ${optionText('base', params['base'] ?? 0)}`,
  counter: (_, value) => `On ${value('on')} / Off ${value('off')}`,
  hours: (_, value) => `MI = ${value('intervalMin')} min`,
  threshold: (_, value) => `On ${value('onFrequency')} / Off ${value('offFrequency')}`,
  math: (_, value, params) => formula(value, params),
  comparator: (_, value) => `On ${value('onLevel')} / Off ${value('offLevel')}`,
  'analog-threshold': (_, value) => `On ${value('onLevel')} / Off ${value('offLevel')}`,
  amplifier: (_, value) => `× ${value('gain')} + ${value('offset')}`,
  watchdog: (_, value) => `+${value('above')} / −${value('below')}`,
  'analog-difference': (_, value) => `On ${value('onLevel')} / Δ ${value('delta')}`,
  mux: (_, value) => ['v1', 'v2', 'v3', 'v4'].map(value).join(' · '),
  ramp: (_, value) => `L1 ${value('level1')} / L2 ${value('level2')}`,
  pi: (_, value) => `SP ${value('setPoint')}, KC ${value('kc')}`,
  pwm: (time) => time('periodS'),
  filter: (_, value) => `SN = ${value('samples')}`,
  'min-max': (_, value) => `Modo ${value('mode')}`,
  average: (time, value) => `${time('averageS')}, SN ${value('sampleCount')}`,
  softkey: (_, __, params) => (params['closed'] === 1 ? 'Cerrado' : 'Abierto'),
  'shift-register': (_, value) => `Q = S${value('number')}.${value('bit')}`,
  'net-input': (_, value) => `V${value('byte')}.${value('vbit')}`,
  'net-output': (_, value) => `V${value('byte')}.${value('vbit')}`,
  'net-analog-input': (_, value) => `VW${value('byte')}`,
  'net-analog-output': (_, value) => `VW${value('byte')}`,
  'float-to-int': (_, value) => `VD${value('byte')} ÷ ${value('resolution')}`,
  'int-to-float': (_, value) => `VD${value('byte')} × ${value('resolution')}`,
};

/** The cams of a weekly timer that are set: L M X J V 08:00-15:00. */
function cams(params: Block['params']): string {
  const set = ['1', '2', '3'].flatMap((cam) => {
    const days = params[`days${cam}`] ?? 0;
    const names = WEEKDAYS.filter((_, day) => (days & (1 << day)) !== 0).join('');
    const [on, off] = [params[`on${cam}`] ?? -1, params[`off${cam}`] ?? -1];
    return names === ''
      ? []
      : [`${names} ${timeOfDay(on) || '--:--'}-${timeOfDay(off) || '--:--'}`];
  });
  return set.length === 0 ? '--:--' : set.join(' · ');
}

/** The formula of an arithmetic block with the brackets its priorities put: ((1+2)×3)−4. */
function formula(value: Show, params: Block['params']): string {
  const terms = ['v1', 'v2', 'v3', 'v4'].map(value);
  const operators = ['1', '2', '3'].map((at) => ({
    sign: optionText(`op${at}`, params[`op${at}`] ?? 0),
    priority: params[`priority${at}`] ?? 0,
  }));
  while (operators.length > 0) {
    const highest = Math.max(...operators.map((item) => item.priority));
    const at = operators.findIndex((item) => item.priority === highest);
    const [found] = operators.splice(at, 1);
    const joined = `${terms[at] ?? ''}${found?.sign ?? ''}${terms[at + 1] ?? ''}`;
    terms.splice(at, 2, operators.length === 0 ? joined : `(${joined})`);
  }
  return terms[0] ?? '';
}

/** What is written under a block: «3 s», «On 20 / Off 20», the text of a message. */
export function paramsText(block: Block): string {
  if (block.text !== undefined) {
    return block.text;
  }
  const shown = (write: (value: number) => string) => (key: string) =>
    block.refs?.[key] ?? write(block.params[key] ?? 0);
  return SUMMARY[block.kind]?.(shown(duration), shown(decimal), block.params) ?? '';
}

/** The value a block gives while the program is tried out, with its decimals. */
export function readingText(block: Block, value: number): string {
  return withPoint(value, block.params['point'] ?? 0);
}
