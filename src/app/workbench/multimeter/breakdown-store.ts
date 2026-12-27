import { Injectable, inject, signal } from '@angular/core';
import {
  breakdownApplies,
  deviceDef,
  isBreakdownAt,
  parseBreakdownSession,
  pickBreakdown,
  serializeBreakdownSession,
  type BreakdownGuess,
  type BreakdownSession,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { BrowserStorage } from '../browser-storage';
import { NoticeBoard } from '../notice-board';
import { SimulationStore } from '../simulation-store';
import { breakdownText, counted, type BreakdownNames } from './meter-texts';

/** Where the fault hunt in progress is kept in this browser. */
export const BREAKDOWN_KEY = 'simulador-montaje/breakdown';

const STARTED =
  'Hay una avería escondida en el panel. Dale tensión, mira qué falla y búscala con el multímetro; cuando la tengas, pulsa «Marcar avería» y pincha el cable o la pieza.';

const REMOVED = 'La avería estaba en lo que acabas de quitar: ya no está en el panel.';

/**
 * Fault mode: a hidden fault in the user's own panel, found by measuring. It counts the
 * measurements and the guesses, and ends when the fault is found, given up, or no longer on the
 * panel because its wire or device was removed.
 */
@Injectable({ providedIn: 'root' })
export class BreakdownStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly simulation = inject(SimulationStore);
  private readonly board = inject(NoticeBoard);
  private readonly storage = inject(BrowserStorage);
  private readonly saved = signal<BreakdownSession | null>(null);

  /** The hunt in progress; it ends for good as soon as its wire or device goes. */
  readonly session = this.saved.asReadonly();
  /** The next click on a wire or a device says where the fault is. */
  readonly guessing = signal(false);

  constructor() {
    const saved = parseBreakdownSession(this.storage.read(BREAKDOWN_KEY) ?? '');
    if (saved !== null && breakdownApplies(this.assemblies.assembly(), saved.breakdown)) {
      this.keep(saved);
    }
    this.assemblies.onChange((next, how) => {
      const session = this.saved();
      if (session === null) {
        return;
      }
      if (how === 'replaced') {
        this.keep(null);
      } else if (!breakdownApplies(next, session.breakdown)) {
        this.keep(null);
        this.board.info(REMOVED);
      }
    });
  }

  /** Hides a fault in the panel, chosen by the seed. */
  start(seed: number = Date.now()): void {
    const breakdown = pickBreakdown(this.assemblies.assembly(), seed);
    if (breakdown === null) {
      this.board.error('No hay nada que averiar: monta y cablea un circuito primero.');
      return;
    }
    this.keep({ breakdown, measurements: 0, attempts: 0 });
    this.board.info(STARTED);
  }

  /** One more measurement taken during the hunt. */
  countMeasurement(): void {
    const session = this.session();
    if (session !== null) {
      this.keep({ ...session, measurements: session.measurements + 1 });
    }
  }

  /** The user says where the fault is. */
  guess(guess: BreakdownGuess): void {
    const session = this.session();
    this.guessing.set(false);
    if (session === null) {
      return;
    }
    const attempts = session.attempts + 1;
    if (!isBreakdownAt(session.breakdown, guess)) {
      this.keep({ ...session, attempts });
      this.board.error('Ahí no está la avería. Sigue midiendo.');
      return;
    }
    const { measurements } = session;
    this.keep(null);
    this.board.info(
      `¡Encontrada! Era ${this.describe(session)}. Te ha llevado ${counted(measurements, 'medida')} y ${counted(attempts, 'intento')}.`,
    );
  }

  /** Ends the hunt and tells where the fault was. */
  giveUp(): void {
    const session = this.session();
    this.keep(null);
    if (session !== null) {
      this.board.info(`La avería era ${this.describe(session)}.`);
    }
  }

  private describe(session: BreakdownSession): string {
    return breakdownText(session.breakdown, this.names());
  }

  private names(): BreakdownNames {
    const assembly = this.assemblies.assembly();
    return {
      labelOf: (id) => this.assemblies.labelOf(id),
      describe: (ref) => this.assemblies.describe(ref),
      wireEnds: (id) => {
        const wire = assembly.wires.find((candidate) => candidate.id === id);
        return wire === undefined ? null : [wire.from, wire.to];
      },
      loadKind: (id, load) => {
        const device = assembly.devices.find((candidate) => candidate.id === id);
        const def = device === undefined ? undefined : deviceDef(device.type);
        return def?.loads?.find((candidate) => candidate.id === load)?.kind ?? null;
      },
    };
  }

  private keep(session: BreakdownSession | null): void {
    this.saved.set(session);
    if (session === null) {
      this.guessing.set(false);
    }
    this.simulation.setBreakdowns(session === null ? [] : [session.breakdown]);
    this.storage.write(BREAKDOWN_KEY, session === null ? '' : serializeBreakdownSession(session));
  }
}
