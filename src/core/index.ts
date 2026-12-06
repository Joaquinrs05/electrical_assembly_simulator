/**
 * The simulator's core: devices, panel geometry, assembly operations and saving. Pure TypeScript,
 * with no Angular, DOM or timers. The app imports it only through this file.
 */
export {
  EMPTY_ASSEMBLY,
  MAINS_FEED_DEVICE,
  MAX_WIRES_PER_TERMINAL,
  addDevice,
  addJumper,
  addWire,
  moveDevice,
  overloadedTerminals,
  removeDevice,
  removeJumper,
  removeWire,
  withFeed,
  type Added,
  type AssemblyError,
  type OverloadedTerminal,
} from './assembly';
export { type MountError, type PlaceRequest } from './mounting';
export {
  CATALOG,
  PARTS_BIN,
  STATION_BUTTONS,
  deviceDef,
  isDeviceType,
  type DeviceDef,
  type TerminalDef,
  type TerminalSide,
} from './catalog';
export {
  DEFAULT_DEVICE_STATE,
  type ActuatorDef,
  type ActuatorKind,
  type DeviceState,
  type LoadDef,
  type Potential,
} from './electrical';
export { terminalKey } from './nets';
export { DC_V, MAINS_V } from './potentials';
export {
  INITIAL_SIM,
  actuate,
  deviceState,
  plugIn,
  resetSimulation,
  simulate,
  unplug,
  type Actuation,
  type LoadRef,
  type SimEvent,
  type SimState,
  type Simulation,
} from './simulator';
export {
  CLASS_PANEL,
  DIN_MODULE,
  RAIL_WIDTH,
  deviceBox,
  mountForDrop,
  railBox,
  terminalPoint,
  type PanelDef,
  type Rail,
} from './geometry';
export {
  ASSEMBLY_FORMAT_VERSION,
  parseAssembly,
  serializeAssembly,
  type ParseError,
} from './serialization';
export {
  WIRE_COLORS,
  type Assembly,
  type Box,
  type Device,
  type DeviceType,
  type Jumper,
  type Mount,
  type Point,
  type Result,
  type TerminalRef,
  type Wire,
  type WireColor,
} from './types';
