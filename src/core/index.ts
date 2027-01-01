/**
 * The simulator's core: devices, panel geometry, assembly operations and saving. Pure TypeScript,
 * with no Angular, DOM or timers. The app imports it only through this file.
 */
export {
  buildCircuit,
  readSchematic,
  type CadError,
  type Circuit,
  type CircuitDevice,
  type CircuitDeviceKind,
  type CircuitElement,
  type ElementKind,
  type Schematic,
  type SchematicPin,
  type SchematicSymbol,
  type SchematicWire,
  type SymbolDef,
  type SymbolKind,
} from './cade-simu';
export {
  matchDevices,
  reviewAssembly,
  type BehaviourFailure,
  type CheckResult,
  type ConnectionIssue,
  type DeviceMatch,
  type Difference,
  type Issue,
  type MatchProblem,
  type Placement,
  type TestStep,
  type Verdict,
} from './checker';
export {
  EMPTY_ASSEMBLY,
  MAX_DELAY_S,
  MAX_WIRES_PER_TERMINAL,
  MIN_DELAY_S,
  addDevice,
  addJumper,
  addWire,
  moveDevice,
  overloadedTerminals,
  removeDevice,
  removeJumper,
  removeWire,
  renameDevice,
  setDelay,
  setTimerMode,
  withFeed,
  type Added,
  type AssemblyError,
  type OverloadedTerminal,
} from './assembly';
export {
  NO_HISTORY,
  record,
  redone,
  stepToRedo,
  stepToUndo,
  undone,
  type History,
} from './history';
export { MAX_LABEL_LENGTH, labelNames } from './labels';
export { type MountError, type PlaceRequest } from './mounting';
export {
  PARTS_BIN,
  STATION_BUTTONS,
  delayOf,
  deviceDef,
  modeOf,
  timerSwitched,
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
  type LoadKind,
  type Potential,
  type TimerDef,
  type TimerMode,
} from './electrical';
export { terminalKey } from './nets';
export {
  INITIAL_SIM,
  actuate,
  advance,
  deviceState,
  plugIn,
  pruneState,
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
  panelOf,
  RAIL_WIDTH,
  deviceBox,
  mountForDrop,
  terminalPoint,
  type PanelDef,
  type Rail,
} from './geometry';
export { parseAssembly, serializeAssembly, type ParseError } from './serialization';
export {
  WIRE_COLORS,
  type Assembly,
  type Box,
  type Device,
  type DeviceSettings,
  type DeviceType,
  type Jumper,
  type Mount,
  type PlateLayout,
  type Point,
  type Result,
  type TerminalRef,
  type Wire,
  type WireColor,
} from './types';
export {
  parseWorkOrder,
  readWorkOrder,
  serializeWorkOrder,
  type SavedWorkOrder,
  type WorkMode,
  type WorkOrder,
} from './work-order';
export {
  DUCT_SIZES,
  PLATE_LIMITS,
  addDuct,
  addRail,
  removeDuct,
  removeRail,
  reshapeDuct,
  type LayoutError,
} from './layout';
export { dragLayout, type LayoutHandle } from './layout-drag';
export {
  addBend,
  clearRoutes,
  dragBend,
  dragSegment,
  keepOnPlate,
  removeBend,
  setRoute,
  wireRoutes,
} from './routing';
export { type WorkmanshipIssue } from './workmanship';
export { parseProgress, recordVerdict, serializeProgress, type Progress } from './progress';
export {
  breakdownApplies,
  isBreakdownAt,
  parseBreakdownSession,
  pickBreakdown,
  serializeBreakdownSession,
  type Breakdown,
  type BreakdownGuess,
  type BreakdownSession,
} from './breakdowns';
export { measure, type MeterMode, type MeterReading, type Probes } from './multimeter';
export {
  CURSOR_ARROWS,
  EMPTY_PROGRAM,
  IO_COUNT,
  blockById,
  blockName,
  type Block,
  type BlockKind,
  type LogoProgram,
} from './logo/program';
export { BLOCK_SPECS, isAnalogPin, type BlockSpec } from './logo/specs';
export { PARAM_RULES, type ParamKind, type ParamRule } from './logo/params';
export { DEFAULT_CLOCK_S, LAST_CLOCK_S, clockAt, dateOf } from './logo/calendar';
export {
  addBlock,
  canName,
  connect,
  disconnect,
  moveBlock,
  removeBlock,
  setParam,
  setRef,
  setText,
  type ProgramError,
} from './logo/edit';
export { parseProgram, serializeProgram } from './logo/program-io';
export {
  EMPTY_MEMORY,
  messagesOf,
  scan,
  withPoint,
  type LogRow,
  type LogoInputs,
  type LogoMemory,
  type ScanResult,
} from './logo/scan';
export { loadProgram, programOf } from './logo/transfer';
