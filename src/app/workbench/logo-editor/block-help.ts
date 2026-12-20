import { BLOCK_SPECS, type BlockKind } from '../../../core';

interface BlockText {
  /** What the block does. */
  readonly does: string;
  /** What the letters or the drawing on it stand for. */
  readonly sign: string;
}

/** What the editor explains of a block when it is selected. */
export interface BlockHelp extends BlockText {
  readonly pins: readonly { readonly name: string; readonly use: string }[];
}

const text = (sign: string, does: string): BlockText => ({ sign, does });

const FREE = 'Las entradas que dejes sin unir no cuentan.';

const TEXTS: Readonly<Record<BlockKind, BlockText>> = {
  input: text(
    'I = Input, entrada. I1 es el borne I1 del LOGO.',
    'Vale 1 mientras llega tensión a ese borne, por ejemplo al apretar un pulsador NA. Elige abajo qué borne lee.',
  ),
  cursor: text(
    'C = Cursor: C1 ▲, C2 ►, C3 ▼ y C4 ◄.',
    'Vale 1 mientras aprietas esa flecha en el frontal del LOGO.',
  ),
  'function-key': text(
    'F = tecla de Función, F1 a F4.',
    'Vale 1 mientras aprietas esa tecla de la pantalla externa LOGO! TD. El panel no la tiene: solo funciona aquí, con «Simular».',
  ),
  'shift-bit': text(
    'S = Shift, desplazamiento.',
    'Da uno de los 8 bits de un registro de desplazamiento del programa.',
  ),
  lo: text(
    'lo = low, «bajo» en inglés. Es una L minúscula, no una i.',
    'Vale siempre 0. Sirve para dejar una entrada de otro bloque apagada de forma fija.',
  ),
  hi: text(
    'hi = high, «alto» en inglés.',
    'Vale siempre 1. Sirve para dejar una entrada de otro bloque encendida de forma fija.',
  ),
  output: text(
    'Q = salida. Es la letra que usan los autómatas para las salidas.',
    'Cierra el contacto de relé de esa salida mientras le llega un 1. Q1 une los bornes Q1.1 y Q1.2.',
  ),
  open: text(
    'X = conector abierto.',
    'No hace nada: sirve para acabar la salida de un bloque que no llevas a ningún sitio.',
  ),
  flag: text(
    'M = Marca.',
    'Guarda un 0 o un 1 dentro del programa, como un relé auxiliar sin bornes. Da lo mismo que le llega.',
  ),
  'analog-input': text(
    'AI = Analog Input, entrada analógica.',
    'Da un número de 0 a 1000 según la tensión del borne (0 a 10 V). En el 12/24RCE, AI1 a AI4 son I7, I8, I1 e I2; el 230RCE no tiene.',
  ),
  'analog-output': text(
    'AQ = salida analógica.',
    'Saca un número de 0 a 1000. El LOGO del panel no tiene este borne: su valor se ve con «Simular».',
  ),
  'analog-flag': text(
    'AM = Marca Analógica.',
    'Guarda un número dentro del programa. Da lo mismo que le llega.',
  ),
  'net-input': text(
    'I con una flecha que entra (NI) = entrada de red.',
    'Lee un bit de la memoria VM, donde otros equipos de la red dejan sus datos.',
  ),
  'net-analog-input': text(
    'AI con una flecha que entra (NAI) = entrada analógica de red.',
    'Lee un número de la memoria VM, donde otros equipos de la red dejan sus datos.',
  ),
  'net-output': text(
    'Q con una flecha que sale (NQ) = salida de red.',
    'Escribe lo que le llega en un bit de la memoria VM, para otros equipos de la red.',
  ),
  'net-analog-output': text(
    'AQ con una flecha que sale (NAQ) = salida analógica de red.',
    'Escribe el número que le llega en la memoria VM, para otros equipos de la red.',
  ),
  and: text(
    '& significa «y».',
    `Da 1 solo si todas sus entradas están a 1, como contactos NA en serie. ${FREE}`,
  ),
  'and-edge': text(
    '& es «y»; ↑ es flanco de subida.',
    `Da un impulso muy corto justo cuando todas sus entradas pasan a estar a 1. ${FREE}`,
  ),
  nand: text(
    '& es «y»; el circulito de la salida niega.',
    `Lo contrario de AND: da 0 solo si todas sus entradas están a 1, como contactos NC en paralelo. ${FREE}`,
  ),
  'nand-edge': text(
    '& es «y»; ↓ es flanco de bajada.',
    `Da un impulso muy corto cuando todas sus entradas estaban a 1 y alguna cae a 0. ${FREE}`,
  ),
  or: text(
    '≥1 significa «una o más».',
    `Da 1 si al menos una de sus entradas está a 1, como contactos NA en paralelo. ${FREE}`,
  ),
  nor: text(
    '≥1 es «una o más»; el circulito de la salida niega.',
    `Lo contrario de OR: da 1 solo si todas sus entradas están a 0, como contactos NC en serie. ${FREE}`,
  ),
  xor: text(
    '=1 significa «solo una».',
    'Da 1 si sus dos entradas son distintas, como una luz con dos conmutadores.',
  ),
  not: text(
    '1 con un circulito en la salida, que es lo que niega.',
    'Da lo contrario de lo que le llega: con 0 da 1 y con 1 da 0, como un contacto NC.',
  ),
  'on-delay': text(
    'T = Tiempo.',
    'Espera T segundos con Trg a 1 y entonces da 1. Si Trg se va antes, vuelve a empezar; al quitarlo, se apaga al momento.',
  ),
  'off-delay': text(
    'T = Tiempo.',
    'Da 1 en cuanto llega Trg y, cuando Trg se va, sigue encendido T segundos más.',
  ),
  'on-off-delay': text(
    'T = Tiempo. TH es el de encender y TL el de apagar.',
    'Tarda TH segundos en encenderse cuando llega Trg y TL segundos en apagarse cuando se va.',
  ),
  'retentive-on-delay': text(
    'T = Tiempo; M = Memoria.',
    'Con un toque en Trg empieza a contar T segundos, aunque lo sueltes, y al acabar da 1 hasta que llegue R.',
  ),
  wiping: text(
    'El dibujo es un impulso; T, lo que dura.',
    'Cuando llega Trg da 1 durante T segundos y se apaga, aunque Trg siga. Si Trg se va antes, se apaga también.',
  ),
  'edge-wiping': text(
    '↑ es flanco de subida; los dibujos, impulsos.',
    'Con un toque en Trg da N impulsos: espera TL segundos y se enciende TH, cada vez. Otro toque lo empieza de nuevo.',
  ),
  'pulse-generator': text(
    'El dibujo es una señal que sube y baja.',
    'Intermitente: mientras En está a 1, se enciende TH segundos y se apaga TL, una y otra vez.',
  ),
  random: text(
    '? = al azar.',
    'Se enciende al azar antes de TH segundos desde que llega En, y se apaga al azar antes de TL desde que se va.',
  ),
  'stair-light': text(
    'T = Tiempo; ! = aviso antes de apagarse.',
    'Luz de escalera: se enciende con Trg y se apaga T segundos después de soltarlo, con un parpadeo de aviso antes.',
  ),
  'dual-switch': text(
    'Dos funciones en una: luz con tiempo y luz fija.',
    'Con un toque en Trg se enciende T segundos; manteniéndolo TL segundos, se queda fija. Otro toque la apaga.',
  ),
  weekly: text(
    '7d = los 7 días de la semana.',
    'Se enciende y se apaga a las horas y los días que pongas. Tiene tres programaciones, que el LOGO llama levas.',
  ),
  yearly: text(
    'MM DD = mes y día.',
    'Está encendido desde la fecha On hasta la fecha Off. Se puede repetir cada año o cada mes.',
  ),
  astro: text(
    '☼ = sol; AC = reloj astronómico.',
    'Vale 1 de día, entre el amanecer y el anochecer del lugar que pongas.',
  ),
  stopwatch: text(
    'SW = Stopwatch, cronómetro.',
    'Mide el tiempo que En está a 1 y lo da como un número, en la unidad TB.',
  ),
  counter: text(
    '+/− = suma o resta.',
    'Cuenta las veces que llega Cnt. Se enciende al llegar a On y se apaga al bajar de Off. Si On es menor que Off, está encendido solo entre los dos.',
  ),
  hours: text(
    'h = horas.',
    'Suma las horas que En está a 1 y se enciende al cumplirse el intervalo MI, para avisar del mantenimiento.',
  ),
  threshold: text(
    'El dibujo son impulsos que se cuentan.',
    'Cuenta los impulsos de Fre en cada tiempo G_T y se enciende o se apaga según lo rápido que lleguen.',
  ),
  math: text(
    '+= es una cuenta; A→, que su salida es un número.',
    'Hace una cuenta con V1, V2, V3 y V4 y los tres operadores. Primero va la de prioridad más alta.',
  ),
  comparator: text(
    'ΔA = diferencia entre dos valores analógicos.',
    'Resta Ax − Ay y se enciende o se apaga según los umbrales On y Off.',
  ),
  'analog-threshold': text(
    'A = valor Analógico; la barra, su umbral.',
    'Se enciende cuando Ax pasa del umbral On y se apaga cuando baja al umbral Off.',
  ),
  amplifier: text(
    'A→ = da un número; ▷ es un amplificador.',
    'Multiplica Ax por la ganancia y le suma el offset.',
  ),
  watchdog: text(
    '±Δ A = cuánto se aparta un valor analógico.',
    'Guarda el valor de Ax cuando llega En y da 1 si después se aparta de él más de lo permitido.',
  ),
  'analog-difference': text(
    'A = valor Analógico; Δ = diferencia entre On y Off.',
    'Se enciende según el umbral On, y el de Off está a una distancia Δ de él.',
  ),
  mux: text(
    'MUX = multiplexor; 1-4, los valores que elige.',
    'Da uno de cuatro números, según S1 y S2: con 0 y 0 da V1; con 0 y 1, V2; con 1 y 0, V3; con 1 y 1, V4.',
  ),
  ramp: text(
    'El dibujo es una rampa; A→, que da un número.',
    'Lleva su valor poco a poco hasta el nivel L1 o L2, para arrancar y parar un motor con suavidad.',
  ),
  pi: text(
    'PI = Proporcional e Integral.',
    'Regulador: cambia su salida, de 0 a 1000, para que la medida PV llegue a la consigna SP.',
  ),
  pwm: text(
    'PWM = modulación por ancho de pulso.',
    'Convierte un número en encendidos y apagados: cuanto mayor es Ax, más parte del periodo T está encendido.',
  ),
  filter: text(
    '∿ = señal que se mueve mucho; Ax, el valor que entra.',
    'Suaviza Ax: da la media de sus últimas SN lecturas.',
  ),
  'min-max': text(
    '↕ = el más bajo y el más alto de Ax.',
    'Recuerda el valor más bajo y el más alto que ha tenido Ax, y da el que elijas en Modo.',
  ),
  average: text('x̄ = media de Ax.', 'Da la media de Ax durante el tiempo ST, con SN lecturas.'),
  latch: text(
    'R = Reset, apagar; S = Set, encender.',
    'Con un toque en S se enciende y se queda encendido hasta que llega R, como un marcha-paro con autoalimentación. Si llegan los dos, gana R.',
  ),
  'pulse-relay': text(
    'Tele = telerruptor; RS = también tiene S y R.',
    'Cambia con cada toque en Trg: uno lo enciende y el siguiente lo apaga.',
  ),
  message: text(
    'Las comillas son un texto.',
    'Muestra un texto en la pantalla del LOGO mientras En está a 1. Si hay varios, sale primero el de más prioridad.',
  ),
  softkey: text(
    'El dibujo es un interruptor.',
    'Interruptor dentro del programa: con En a 1, da 1 si está marcado como cerrado.',
  ),
  'shift-register': text(
    '>> = desplazar.',
    'Guarda 8 bits en fila. Con cada toque en Trg todos avanzan un puesto y entra el valor de In.',
  ),
  'math-error': text(
    '+= es una cuenta; E, error.',
    'Da 1 si la instrucción aritmética que vigila divide por cero o se sale de rango.',
  ),
  'float-to-int': text(
    'F = Float, número con decimales; I = Integer, número entero.',
    'Lee un número con decimales de la memoria VM, lo divide por la resolución y lo da como entero.',
  ),
  'int-to-float': text(
    'I = Integer, número entero; F = Float, número con decimales.',
    'Multiplica Ax por la resolución y lo escribe con decimales en la memoria VM.',
  ),
  'data-log': text(
    'L = Log, registro.',
    'Apunta la hora y los valores que elijas cada vez que En pasa a 1.',
  ),
};

/** What each pin is for; a block that uses it in its own way has its own line, as «kind.pin». */
const PINS: Readonly<Record<string, string>> = {
  Trg: 'Trigger, disparo: la señal que lo pone en marcha.',
  R: 'Reset: lo apaga y lo pone a cero.',
  S: 'Set: lo enciende.',
  En: 'Enable, habilitar: solo trabaja con un 1.',
  Ax: 'El valor analógico que mira.',
  'counter.R': 'Reset: vuelve al valor inicial y lo apaga.',
  Cnt: 'Count, contar: cuenta uno cada vez que pasa de 0 a 1.',
  Dir: 'Dirección: con 0 suma y con 1 resta.',
  'shift-register.Dir': 'Dirección: con 0 avanzan de S1 a S8 y con 1, de S8 a S1.',
  'shift-register.Trg': 'Disparo: cada toque desplaza los bits un puesto.',
  'pulse-relay.Trg': 'Disparo: cada toque cambia la salida.',
  In: 'El bit que entra en la fila.',
  Inv: 'Invertir: con 1, lo encendido pasa a apagado y al revés.',
  Lap: 'Vuelta: con 1 congela el valor que da, pero sigue contando.',
  'hours.R': 'Reset: empieza otro intervalo, sin borrar las horas totales.',
  'hours.En': 'Las horas se suman mientras está a 1.',
  Ral: 'Reset all: borra también las horas totales.',
  Fre: 'Frecuencia: por aquí llegan los impulsos que cuenta.',
  Ay: 'El valor analógico que se resta.',
  S1: 'Primera señal para elegir el valor.',
  S2: 'Segunda señal para elegir el valor.',
  'min-max.S1': 'En el modo 2: con 0 da el mínimo y con 1, el máximo.',
  Sel: 'Selección: con 0 va al nivel L1 y con 1, al L2.',
  St: 'Stop: con 1 baja poco a poco hasta parar.',
  'A/M': 'Automático o manual: con 1 regula solo y con 0 da el valor Mq.',
  PV: 'Process Value: la medida real que quieres regular.',
};

/** Pins called 1 to 4 are all alike: the text of the block already explains them. */
const NUMBERED_PIN = /^\d$/;

/** What a block does, what its letters mean and what each of its named pins is for. */
export function helpOf(kind: BlockKind): BlockHelp {
  const pins = BLOCK_SPECS[kind].pins
    .filter((pin) => !NUMBERED_PIN.test(pin))
    .map((name) => ({ name, use: PINS[`${kind}.${name}`] ?? PINS[name] ?? '' }));
  return { ...TEXTS[kind], pins };
}
