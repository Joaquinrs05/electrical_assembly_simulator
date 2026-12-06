/**
 * The simulator's core: devices, panel geometry, assembly operations and saving. Pure TypeScript,
 * with no Angular, DOM or timers. The app imports it only through this file.
 */
export {
  EMPTY_ASSEMBLY,
  MAX_WIRES_PER_TERMINAL,
  addDevice,
  addJumper,
  addWire,
  moveDevice,
  overloadedTerminals,
  removeDevice,
  removeJumper,
  removeWire,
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
