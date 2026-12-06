# Electrical Assembly Simulator

A "PC Building Simulator" for electrical control panels, made to practise the wiring exams of an industrial robotics course. You see the panel, take devices from the parts bin, clip them onto a DIN rail, run wires from terminal to terminal and switch the power on to see whether it works. It doesn't train your hands (stripping, ferrules, tightening), but it does train how a panel is assembled and wired.

The interface is in Spanish, the language of the course.

![The class panel, the first one to be simulated](docs/class-panel.jpg)

_The class panel, the first one to be simulated._

![The simulator's workbench with the panel powered: relay K1 holds itself on, the on-delay timer KT1 has switched and the red light of H1 is lit](docs/workbench.png)

_The simulator today (phase F2): a start-stop circuit with self-holding. S1 has started relay K1, which holds itself on, and three seconds later the on-delay timer KT1 has switched and lit the red light of H1. K2, the contactor KM1 and the off-delay timer KT2 are placed but not wired yet._

## How it is used

1. **Work order.** You get the schematic and the bill of materials, for example "start-stop of a relay with a pilot light".
2. **Assembly.** You drag each device from the parts bin to a DIN rail, where it snaps into place.
3. **Wiring.** You click a terminal and then another, and a wire of the chosen colour runs between them. Terminal blocks are joined with jumpers, and a terminal with more than two wires raises a warning.
4. **Review.** It checks that every connection in the schematic is there, that none is extra, and how tidy the wiring is.
5. **Power on.** You switch the circuit breaker on and test: you press the buttons, the pilot lights turn on, the relay clicks and the timer runs. A short circuit trips the breaker.
6. **Result.** It shows which tests pass and what fails, marked on the schematic and on the panel.

Modes:

- **Guided:** highlights the next connection.
- **Exam:** you only get the schematic, and it is checked at the end.
- **Free:** you build whatever you want.
- **Fault** (later): the panel comes with a fault, and you find it with the multimeter.

## The class panel

A perforated mounting plate with two DIN rails and three cable ducts, and the devices below. The terminal numbering is the usual one, and it is marked as unverified in the catalog until it is checked on the real devices.

| Device | Terminals | What it does |
|---|---|---|
| Two-pole circuit breaker (Merlin Gerin K60N C10) | 1-2, 3-4 | Switches the 230 V supply on and off; trips on a short circuit |
| Power supply, 230 V AC → 24 V DC (Omron S8FS-G10024C) | L, N, PE → +V, −V | Gives 24 V when it gets 230 V; protects itself on a short circuit |
| Feed-through and earth terminal blocks | Top and bottom | Top and bottom are the same point; neighbouring blocks are joined with jumpers |
| Modular push button with pilot light (CHNT NP9) | 13-14 or 11-12, X1-X2 | The green NO contact closes when pressed and the red NC contact opens; the built-in light works as a separate pilot light |
| Double pilot light (CHNT ND9) | X1-X2 per light | Lights at its rated voltage (24 V or 230 V); burns out above it |
| Push-button station: emergency stop, start, stop | NC, NO, NC | Mounted on the plate, not on the rail. The emergency stop stays latched until it is turned |
| Relay with socket, 2 or 3 changeover contacts | A1-A2, 11-12-14, 21-22-24, 31-32-34 | With the coil energized, each changeover switches: x1 is the common, x2 the NC and x4 the NO contact |
| Timer relay | A1-A2, 15-16-18 | On-delay: switches T s after it is powered. Off-delay: switches at once and switches back T s after power is removed |
| Contactor | A1-A2, 1-2 / 3-4 / 5-6, 13-14, 21-22 | Like a relay, with power contacts |
| LOGO! 12/24RCE | L+, M, I1-I8, Q1-Q4 (1-2) | Runs the exercise's program |

## Why build it

A search on 4 December 2026 found no free tool that does this:

- CADe_SIMU simulates the schematic, but not the assembly, and its LOGO only drives outputs when it is connected to a real LOGO.
- Browser PLC simulators ([Coddy](https://coddy.tech/playground/plc), [Engineers Universe](https://engineersuniverse.com/labs/engineering/plc/virtual-plc-lab)) focus on the program, not on the wiring.
- Wiring in virtual reality ([AryaXR](https://www.meta.com/experiences/1200706823131741/)) covers domestic installations and needs a headset.

## Technical design

### Technologies

- **Angular 22 and TypeScript**, the same versions as [lidar-explorer](https://github.com/Joaquinrs05/lidar-explorer).
- **SVG for drawing.** Canvas suits thousands of points, but here there are a few dozen devices to click. In SVG each terminal is an element with its own click and hover, zooming doesn't pixelate, and colours change with CSS. Everything is drawn in real millimetres (18 mm DIN module, 35 mm rail), so the proportions are the real ones.
- **Signals** for the state. Dragging and wiring are written by hand with pointer events, because the CDK drag and drop is designed for HTML lists, not for snapping devices onto a rail.
- **Core in pure TypeScript**, without Angular: the model, the electrical engine, the checker and the CADe_SIMU reader, tested with **Vitest**. It works as a library; Angular only draws it and collects the clicks.
- **No backend.** Assemblies and progress are saved in localStorage and can be exported to JSON.
- **Hosting on Vercel**, so it also opens on a phone.

### Objects

```ts
// CATALOG: what each kind of device is like (one file per kind)
interface DeviceDef {
  kind: DeviceKind;          // 'terminal-block' | 'push-button' | 'relay' | 'timer-relay' | 'logo' | …
  modules: number;           // width on the rail
  terminals: TerminalDef[];  // { id: 'A1', side: 'top', x: 4 }
  links(s: DeviceState): [string, string][];   // what it joins inside NOW: ['13', '14'] while pressed
  loads?: Load[];            // coil A1-A2 at 24 V, light X1-X2, LOGO input I1
  source?: Source;           // the power supply gives +24/0 V on +V/−V when it gets L and N
  update?(s: DeviceState, dt: number): void;   // coil → contacts, time, program
}

// ASSEMBLY: what you build (saved as JSON)
interface Assembly { devices: Device[]; wires: Wire[] }
interface Device { label: string; kind: DeviceKind; mount: RailMount | PlateMount; settings?: Settings } // 'K1', 'S1'
interface Wire { from: TerminalRef; to: TerminalRef; color: WireColor }
type TerminalRef = `${string}:${string}`;      // 'K1:A1'

// SIMULATION: what happens with the power on
interface DeviceState { pressed?: boolean; energized?: boolean; elapsed?: number; tripped?: boolean; burnt?: boolean }
interface Net { terminals: TerminalRef[]; potential: 'L' | 'N' | '+24' | '0V' | null }

// WORK ORDER
interface WorkOrder {
  title: string;
  schematic: string;                               // the CADe_SIMU .cad file it comes from
  materials: { kind: DeviceKind; label: string }[];
  nets: TerminalRef[][];                           // [['S1:14', 'K1:14', 'K1:A1'], …]
  steps: Step[];                                   // press S1 · wait 3 s · press S0
  logo?: LogoProgram;                              // the LOGO program, if the exercise has one
}
```

The key is `DeviceDef`. The engine doesn't know what a contactor is: it only asks each device what it joins inside, which loads it has and how it updates. Adding a new device takes one file in the catalog, without touching the engine.

They are called devices, not components, so that they aren't confused with Angular components. A single `DeviceComponent` draws any device from its `DeviceDef` (body, terminals and label), plus a few details for each kind, such as the button, the light or the mushroom head.

### Simulation cycle

It is a switch-level model: it says what is connected to what and what is live, but it doesn't compute currents. That is enough for control circuits. The cycle repeats every frame, at ×1 or ×10:

1. **Nets:** union-find over the wires and each device's `links()`, which gives the groups of joined terminals (the connected components of the graph).
2. **Potentials:** each source marks its net. If two different potentials meet in one net, there is a short circuit: the breaker trips, or the power supply protects itself if it happens on the 24 V side.
3. **Loads:** each load looks at the potentials of its two terminals. At its rated voltage it lights up or energizes; above it, it burns out.
4. **Update:** coils move their contacts, timers add up time, and the LOGO runs its scan cycle (it reads the inputs, runs the program and writes the outputs). If any contact has changed, the cycle goes back to step 1. If it doesn't settle within 20 rounds, it warns that the relay is chattering.

### Checker

- **Connections:** it uses the same union-find, but only with wires, jumpers and terminal blocks, without the contacts. Each net of the exercise has to end up in a single group, and no group may join two nets. Any way of joining them is valid, as a chain or as a star, and passing through terminal blocks doesn't count as an error. It compares graphs, not drawings.
- **Contact assignment:** CADe_SIMU draws relay contacts as 13-14 (NO) and 11-12 (NC), but the class relays have changeover contacts (11-12-14, 21-22-24, …). The checker tries every valid assignment of the schematic's contacts to the changeovers and keeps the best one, just as you choose which changeover to use on the real panel.
- **Function:** the `steps` run on your assembly and on the solution, which is built automatically by joining each net. Then the pilot lights and coils are compared at each step, like integration tests. Nobody has to write the expected result by hand.
- **Workmanship:** like the review sheet used in class, it flags untidy wiring even when the circuit works: more than two wires on a terminal, wrong colours, wires outside the ducts, or field devices that aren't wired through terminal blocks.

### Work orders and the CADe_SIMU reader

The exercises come from the course's CADe_SIMU circuits: relay circuits 1 to 8, the contactor circuit, the exam reviews, and the LOGO practices 3.1 and 3.2.

The reader merges the symbols that share a label into one device (coil -K1 and contact -K1) and joins the wires by their coordinates, so the `materials` and the `nets` come out on their own. The schematic is redrawn in SVG from the same file, so the errors can be marked on it. Only the `steps`, and the LOGO program if there is one, are written by hand, because `.lsc` files aren't read. Every relay exercise also gets the common power section (mains → breaker → power supply), even if the `.cad` doesn't draw it. If a `.cad` doesn't parse, that exercise is written by hand.

> [!NOTE]
> **The `.cad` format (CADe_SIMU V4.2)**
>
> - It is a single line of ASCII text. Each symbol carries its code, its label and the names of its pins: `*idx*code#label##pin1#pin2#...*flags*x*y*...`
> - Codes:
>   - push buttons and switches: 8000/8001 NO/NC push button, 8004/8005 another push button style, 8008 NO switch;
>   - contacts: 7000/7001 NO/NC auxiliary contact, 7004/7005 on-delay timed contact NO/NC, 7008/7009 off-delay timed contact NO/NC, 2001 contactor power contacts;
>   - coils and loads: 9000 coil, 9004/9005 on-delay/off-delay timer coil (with its seconds), 9008 pilot light;
>   - sensors: 7506 two-wire detector, 7501/7507 other sensors;
>   - supply and protection: 6008 circuit breaker, 3000/3001 L/N, 3014 24 V power supply;
>   - controller: 10202 LOGO;
>   - wiring: 4000/4009 wire on +/L and −/N, 4018 plain wire, 4001 junction point;
>   - drawing: 20000 title block.
>
>   The meanings of 8004/8005, 7005/7009, 7501/7507 and 4018 are inferred from the files and will be confirmed when the reader is written.
> - Two-pin symbols have their pins at (x, y) and (x, y+12), on a grid of 3.
> - Wires are stored normalized (x1 ≤ x2, y1 ≤ y2). A wire that reaches the middle of another one only connects if there is a junction point (4001).

### Folders

```
src/core/             pure TypeScript + tests
├─ types.ts
├─ geometry.ts        millimetres, DIN module, the class panel layout
├─ catalog/           circuit-breaker.ts, power-supply.ts, terminal-block.ts, push-button.ts, relay.ts…
├─ assembly.ts        placing devices and running wires
├─ nets.ts            union-find
├─ simulator.ts       the cycle
├─ checker.ts
└─ cade-simu/         CADe_SIMU reader
src/app/              Angular: panel, device, wire, parts bin, work order, result,
                      and the assembly store (signals)
public/work-orders/   the .cad and the steps of each work order
```

### First tests

They act as the specification of the core:

1. An NO push button with a 24 V pilot light: the light turns on while the button is pressed and off when it is released.
2. Joining L and N trips the breaker. Joining +V and −V makes the power supply protect itself.
3. A 24 V pilot light connected to 230 V burns out.
4. Start-stop with self-holding: K1 stays on after S1 is released and drops out with S0.
5. A 3 s on-delay timer switches at 3 s, not before.
6. A relay that cuts its own coil raises the chattering warning.
7. The checker accepts the same circuit wired as a chain and as a star, accepts any valid contact assignment, and detects two nets joined together.
8. `Ejercicio 1.cad` yields the right materials and nets.

## Roadmap

Each phase leaves something that can already be used.

| Phase | What gets done | Status |
|---|---|---|
| F0 · Panel | Angular project with the core and Vitest. Plate, DIN rails and ducts like the class panel. Parts bin with the breaker, power supply, terminal blocks, push buttons, pilot lights and push-button station. Coloured wires. Save and load | Done |
| F1 · Power | The simulation cycle: you press, the pilot lights turn on, and the protection trips on a short circuit | Done |
| F2 · Relays | Relays with 2 and 3 changeovers, contactor, on-delay and off-delay timers, two-wire sensor. In free mode, circuits 3 to 8 can be built and tested | Done |
| F3a · Work orders | CADe_SIMU reader, SVG schematic, materials, connection and function checker, exam mode, errors marked on the schematic and on the panel | Next |
| F3b · Wiring well | Workmanship review (colours, wires per terminal, terminal blocks and jumpers, ducts), wires along the ducts, guided mode, progress | — |
| F4 · LOGO | The LOGO with each exercise's program, and practices 3.1 and 3.2 | — |
| F5 · Extras | Multimeter and fault mode, selector switch, limit switch, three-wire sensor, thermal relay and motor, offline use | Whenever there's time |

## Still to verify on the real panel

The catalog marks terminal numbering as `verified: false` until it is checked against close-up photos of the relay sockets, timer relays, NP9 push buttons, ND9 pilot lights, push-button station, power supply and breaker. The wire colour code required in class and the dimensions of the plate, rails and ducts are also pending.

## Development

It needs Node 26 and npm 12.

| Command | What it does |
|---|---|
| `npm install` | Installs the dependencies |
| `npm start` | Dev server on http://localhost:4200 |
| `npm test` | Core tests (Node) and app tests (jsdom) |
| `npm run verify` | Formatting, types, lint, tests with the 90 % core coverage gate, and the production build; CI runs it on every pull request |

The core in `src/core/` is plain TypeScript with no Angular, DOM or timers, so all of the electrical logic can be tested in Node. The Angular app in `src/app/` only draws it and turns pointer gestures into actions.

## License

[MIT](LICENSE)
