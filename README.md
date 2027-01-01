# Electrical Assembly Simulator

A "PC Building Simulator" for electrical control panels, made to practise the wiring exams of an industrial robotics course. You see the panel, take devices from the parts bin, clip them onto a DIN rail, run wires from terminal to terminal and switch the power on to see whether it works. It doesn't train your hands (stripping, ferrules, tightening), but it does train how a panel is assembled and wired.

The interface is in Spanish, the language of the course.

![The class panel, the first one to be simulated](docs/class-panel.jpg)

_The class panel, the first one to be simulated._

![The simulator's workbench with a work order open and the power on: a start-stop wired through the ducts with its lamp lit, its schematic beside the panel, and the check saying it is as drawn, works and is tidy](docs/workbench.png)

_The simulator today: a start-stop wired through the ducts, with brown L, blue N, red +24 V, dark blue 0 V and the earth in green-yellow. The power is on, the relay holds itself in and the lamp is lit. The check says the panel is as drawn, works and is tidy. The schematic in the picture is one of the test circuits, not a class exercise._

![The LOGO program editor with a traffic light: a palette of blocks, the program on a grid, and beside it what the selected on-delay timer does, what its letters mean and its time](docs/logo-editor.png)

_The LOGO's program editor with a traffic light. The selected block is explained on the right._

## How it is used

1. **Work order.** You open the exercise's CADe_SIMU schematic (`.cad`) from your computer. The simulator redraws it beside the panel and lists the material it needs.
2. **Assembly.** You drag each device from the parts bin to a DIN rail, where it snaps into place, and give it its label in the schematic (K1, M, H1…).
3. **Wiring.** You click a terminal and then another, and a wire of the chosen colour runs between them. Terminal blocks are joined with jumpers, and a terminal with more than two wires raises a warning.
4. **Review.** It checks the material, that every connection in the schematic is there and none is extra, that the panel behaves like the schematic, and how tidy the wiring is.
5. **Power on.** You switch the circuit breaker on and test: you press the buttons, the pilot lights turn on, the relay clicks and the timer runs. A short circuit trips the breaker.
6. **Result.** It shows which tests pass and what fails, marked on the schematic and on the panel.

The panel is kept in the browser between visits. The buttons in the header export it to a file, import one, open a schematic and clear the panel; importing over a panel with devices asks first. If the browser cannot save, the page says so and goes on working, and a saved panel that cannot be read is put aside to be downloaded from «Archivo».

Every change to the panel can be undone and done again, with the arrows in its corner or with Ctrl+Z and Ctrl+Shift+Z, as long as the power is off. Reloading the page forgets them.

On a phone:

- One finger moves the panel and two fingers zoom it. A tap on a device selects it, and once it is selected a finger drags it, like a rail or a duct.
- A device is dragged from the parts bin, or tapped there and then on the panel. With the power on, the parts bin and the wire colours leave the screen to the panel.
- With a schematic open, a switch goes from the panel to the schematic and its check, and the next step or the issue being looked at stays in sight under the panel. A tablet held upright does the same.

Modes:

- **Practice:** the schematic and its material; you check whenever you like.
- **Exam:** you only get the schematic, and it is checked when you hand it in.
- **Free:** you build whatever you want, with no work order open.
- **Guided:** shows and marks the next thing to do while you build: a device, a join, then what is untidy.
- **Fault:** «Meter avería» hides a fault in your own panel: a wire cut inside its insulation, a lamp or coil open, a contact that never closes or one welded closed. You power it, see what fails and find it with the multimeter, which measures volts with the power on and continuity with it off; then you mark the wire or the device. It counts your measurements and your guesses.

A LOGO is programmed in the simulator: select it and press «Programar». The editor works like LOGO!Soft: blocks from a palette, joined from an output to an input, a test mode with the inputs switched by hand, and «Guardar en el LOGO». Selecting a block explains it: what it does, what its letters stand for and what each pin is for. Programs can be exported and imported as JSON.

The palette has the 63 blocks of LOGO!Soft Comfort V8.3, and each follows the rules of Siemens' LOGO! system manual (7/2022). Analog values only join analog pins, a parameter can take the actual value of another block, and a message can show one, as `{B003}`. The test mode also has the analog inputs, the cursor and function keys, the screen, the LOGO's clock and buttons to skip time ahead. On the panel:

- The keys on the LOGO's front are the cursor keys and OK, and its screen shows the message of highest priority.
- The 12/24RCE reads AI1-AI4 on I7, I8, I1 and I2; the panel only has 24 V, which reads as 1000, like anything over 10 V. The 230RCE has no analog inputs.
- The function keys F1-F4 only work in the test mode, since they are on a LOGO! TDE that the panel does not have, and AQ1-AQ8 have no terminals, since they need an expansion module.
- The network blocks and the float converters read and write the LOGO's own variable memory: there is no network.
- Nothing is retentive: the LOGO starts afresh, its clock too, each time it gets power.

## The class panel

A perforated mounting plate with a cable duct along the top, a DIN rail and a duct under it, and the devices below; the lower half of the plate is free for plate devices such as the sensor or the push-button station. The plate can be laid out as the user likes: rails and ducts are added from the parts bin, a tap chooses one, and then it can be dragged, stretched from either end or taken away (a rail only when it is empty); ducts come in 25, 40 and 60 mm, and the plate is resized from its bottom-right corner. A rail keeps room for its devices, so a duct or another rail cannot go where they clip on. The terminal numbering is the usual one, and it is marked as unverified in the catalog until it is checked on the real devices.

| Device | Terminals | What it does |
|---|---|---|
| Two-pole circuit breaker (Merlin Gerin K60N C10) | 1-2, 3-4 | Switches the 230 V supply on and off; trips on a short circuit |
| Power supply, 230 V AC → 24 V DC (Omron S8FS-G10024C) | L, N, PE → +V, −V | Gives 24 V when it gets 230 V; protects itself on a short circuit |
| Feed-through and earth terminal blocks, four clamps | 1 and 3 above, 4 and 2 below | All four clamps are the same point; neighbouring blocks are joined with jumpers |
| Modular push button with pilot light (CHNT NP9) | 13-14 or 11-12, X1-X2 | The green NO contact closes when pressed and the red NC contact opens; the built-in light works as a separate pilot light, at 24 V or 230 V |
| Double pilot light (CHNT ND9) and single amber one (JJ EIB JD9) | X1-X2 and X3-X4; X1-X2 | Every light of the simulator takes 24 V and 230 V alike, so there is one of each to choose from. The real ones are made for one voltage: check the label before wiring them |
| Push-button station: emergency stop, start, stop | NC, NO, NC | Mounted on the plate, not on the rail. The emergency stop stays latched until it is turned |
| Relay with socket, 2 or 3 changeover contacts | A1-A2, 11-12-14, 21-22-24, 31-32-34 | With the coil energized, each changeover switches: x1 is the common, x2 the NC and x4 the NO contact |
| Multifunction timer relay (WENGART TBT7-A1), 12-240 V AC/DC | A1, S, A2, 15-16-18 | Its dial sets the function. On-delay: the signal goes to A1, and it switches T s after it is powered. Off-delay: powered for good on A1-A2, the signal goes to S; it switches at once and switches back T s after the signal goes. It works on 24 V and on 230 V. It has one changeover: when a schematic draws an NO and an NC timed contact with different commons, both are wired from 15, as in class. Exercise 7, whose two NO timed contacts switch 24 V and 230 V, cannot be wired as drawn with one timer |
| Contactor | A1-A2, 1-2 / 3-4 / 5-6, 13-14, 21-22 | Like a relay, with power contacts |
| Three-wire sensor | BN +, BU −, BK output | Its output gives +24 V while it is powered and detects (PNP assumed) |
| Selector switches: 0-I, I-0-II and key 0-I (generic) | 13-14, and 23-24 on the three-position one | Stay where they are turned. Not seen on the class panel yet, so their numbering is the usual one |
| Limit switch with a roller lever (generic) | 13-14 NO, 21-22 NC | Mounted on the plate; acts while its lever is held down |
| LOGO! 230RCE and LOGO! 12/24RCE (which one the class has is not known yet) | L1, N (or L+, M), I1-I8, Q1-Q4 (Q1.1-Q1.2…) | Runs the program made in the simulator's block editor; its relay outputs follow it. The 230RCE takes 230 V on its supply and inputs, as CADe_SIMU draws it; the 12/24RCE is fed from the power supply |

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
- **Hosting on Vercel.** Its Web Analytics counts the visits to the deployed site, without cookies and with nothing of what is built.
- **Small screens** are described once, in `src/app/_screens.scss`: a phone upright, a phone on its side, and a screen where the schematic does not fit beside the panel.

### Objects

```ts
// CATALOG: what each kind of device is like (the main fields)
interface DeviceDef {
  type: DeviceType;          // 'terminal-block' | 'np9-green' | 'relay-3co' | 'timer' | 'nd9' | …
  width: number; height: number;                // millimetres
  mounting: RailMounting | PlateMounting;
  terminals: TerminalDef[];  // { id: 'A1', x: 4, y: 5, side: 'top' }
  numbering: { source: string; verified: boolean };   // where the terminal numbers come from
  actuators?: ActuatorDef[]; // what is operated by hand: a button, a lever
  links?(state: DeviceState, settings: DeviceSettings): Link[];   // what it joins inside NOW: ['13', '14'] while pressed
  loads?: LoadDef[];         // coil A1-A2 at 24 V, light X1-X2 from 24 V to 230 V, LOGO input I1
  source?: SourceDef;        // the power supply gives +24/0 V on +V/−V when it gets L and N
  timer?: TimerDef;          // how a timer relay's contacts follow its coil
  step?(state: DeviceState, settings: DeviceSettings, dtS: number): DeviceState;   // one cycle of a LOGO
}

// ASSEMBLY: what you build (saved as JSON with a format version)
interface Assembly { devices: Device[]; wires: Wire[]; jumpers: Jumper[]; layout?: PlateLayout }
interface Device { id: string; type: DeviceType; label: string; mount: Mount; settings?: DeviceSettings }
interface Wire { id: string; from: TerminalRef; to: TerminalRef; color: WireColor; route?: Point[] }
interface TerminalRef { device: string; terminal: string }

// SIMULATION: what happens with the power on
interface DeviceState { actuated: string[]; tripped: boolean; burnt: string[]; energized: string[]; sinceS: number; logo?: LogoRun }
type Potential = 'L' | 'N' | 'PE' | '+24' | '0V';

// WORK ORDER: a CADe_SIMU schematic the user opens, and the circuit it asks for
interface WorkOrder { name: string; schematic: Schematic; circuit: Circuit }
interface Circuit { devices: CircuitDevice[]; elements: CircuitElement[]; netCount: number }
interface CircuitDevice { name: string; kind: 'relay' | 'timer-on' | …; types: DeviceType[]; delayS: number | null }
interface CircuitElement { device: number; kind: 'coil' | 'contact' | 'lamp' | …; contact: 'no' | 'nc' | null; nets: number[] }
```

The key is `DeviceDef`. The engine doesn't know what a contactor is: it only asks each device what it joins inside, which loads it has and how it updates. Adding a new device takes one file in the catalog, without touching the engine.

They are called devices, not components, so that they aren't confused with Angular components. A single `DeviceComponent` draws any device from its `DeviceDef` (body, terminals and label), plus a few details for each kind, such as the button, the light or the mushroom head.

### Simulation cycle

It is a switch-level model: it says what is connected to what and what is live, but it doesn't compute currents. That is enough for control circuits. The cycle repeats every frame, at ×1 or ×10, in steps of at most 0.05 s of simulated time so that no short pulse is missed:

1. **Nets:** union-find over the wires and each device's `links()`, which gives the groups of joined terminals (the connected components of the graph).
2. **Potentials:** each source marks its net. If two different potentials meet in one net, there is a short circuit: the breaker it is under trips (each one, if several have their own), or the power supply protects itself if it happens on the 24 V side.
3. **Loads:** each load looks at the potentials of its two terminals. At a voltage it is made for it lights up or energizes; above it, it burns out, like a 24 V coil at 230 V.
4. **Update:** coils move their contacts, timers add up time, and the LOGO runs its scan cycle (it reads the inputs, runs the program and writes the outputs). If any contact has changed, the cycle goes back to step 1. If it doesn't settle within 20 rounds, it warns that the relay is chattering.

### Checker

- **Devices:** each schematic device is found by its label on the panel: K1 for −K1. A device can carry several names separated by «/», like the push-button station (P/M) or a double pilot (L1/L2). The mains, the breaker and the power supply are also found by type when there is just one.
- **Timers:** the function and the delay set on each timer must be the schematic's (9004 is on-delay, 9005 off-delay, and the seconds are written on the coil).
- **Connections:** it uses the same union-find, but only with wires, jumpers and what is joined for good inside a device (the clamps of a terminal block, the twin outputs of the power supply), without the contacts. Each net of the schematic has to end up in a single group, and no group may join two nets. Any way of joining them is valid, as a chain or as a star, and passing through terminal blocks doesn't count as an error. It compares graphs, not drawings.
- **Contact assignment:** CADe_SIMU draws relay contacts as 13-14 (NO) and 11-12 (NC), but the class relays have changeover contacts (11-12-14, 21-22-24, …). A depth-first search places every part of the schematic in a slot of its device: any changeover, either way round, and an NO and an NC contact on one changeover when they share their common, just as you choose on the real panel. With mistakes in the wiring no placement fits perfectly, and each part goes where it agrees best with the wiring, so the mistakes can be named.
- **Function:** nobody writes test steps or expected results. The checker operates your panel and the ideal wiring of your same devices side by side: each button and sensor, pairs of them, and a fixed pseudo-random sequence, waiting for the timers. The first time a lamp, a coil or a trip differs, it shows the steps that led there.
- **Verdict:** correct; works but not as drawn; does not work; or incomplete, when devices are missing or wrong and the function cannot be tested.
- **Workmanship:** like the review sheet used in class, it flags untidy wiring even when the circuit works: more than two wires on a terminal, level runs outside the ducts, green-yellow used for anything but earth or earth in another colour, light blue used for anything but the neutral, the push-button station or a sensor wired straight to a rail device instead of through terminal blocks, and a device with an earth terminal left unearthed. A panel as drawn that works but is untidy gets its own verdict.
- **Wires through the ducts:** every wire runs on its own out of its terminal to the nearest duct, along it in a lane of its own and out to the other terminal, down the side of the plate when it changes duct. The user can then move its bends and stretches by hand, or send it back through the ducts.

### Work orders and the CADe_SIMU reader

The exercises are the course's CADe_SIMU circuits. They are not in this repository: you open your own `.cad` from your computer, and it stays in your browser. The specs use small schematics written for them in the same format.

The reader merges the symbols that share a label into one device (coil −K1 and contact −K1) and joins the wires by their coordinates, so the material and the nets come out on their own. The schematic is redrawn in SVG from the same file, so the errors can be marked on it. Every L and N symbol is the same line and neutral, a breaker drawn twice (over the control and the power circuits) is one device, and when the `.cad` draws no breaker the mains feeds the rest through one, as on the class panel. Any pilot light can play a lamp, whatever its voltage. An off-delay timer coil is wired as on the class timer: the signal the schematic draws on its A1 goes to S, and A1 takes the + of its supply for good (or L, at 230 V). The timer's NO and NC timed contacts come out of one common, 15: when the schematic draws them with different commons and one is further down the same branch, the other contact takes its common from there too, as the teacher's correction of an exam does. The material says so beside the timer. A LOGO is its CPU (P1, P2 and I1-I8) and four relay outputs; CADe_SIMU lets it run with P1 free, so P1 takes the other pole of the supply P2 is on, and the LOGO the schematic asks for is the 230RCE on the mains or the 12/24RCE on the power supply.

> [!NOTE]
> **The `.cad` format (CADe_SIMU V4.2)**
>
> - It is a single line of `*`-separated text. Each record is an index, `code#label##name#name#…` and numbers up to one that ends in `#`: the symbol's origin is at fields 8 and 9, a wire's ends at 8 to 11. The records end with `$$$`. Files are written in Windows-1252.
> - Codes:
>   - push buttons: 8000/8001 NO/NC, 8004/8005 another NO/NC style;
>   - contacts: 7000/7001 NO/NC auxiliary contact, 7004/7005 on-delay timed contact NO/NC, 7008/7009 off-delay timed contact NO/NC, 2001 contactor main contacts;
>   - coils and loads: 9000 coil, 9004/9005 on-delay/off-delay timer coil, 9008 pilot light;
>   - sensors: 7506 two-wire, 7501/7507 three-wire (+, −, output);
>   - supply and protection: 6008 two-pole breaker, 3000/3001 L/N, 3003 single-phase supply (L and N in one symbol, N 6 above L), 3014 24 V power supply;
>   - controller: 10202 LOGO;
>   - wiring: 4000/4009 wire on +/L and −/N, 4018 and 4019 plain wires, 4001 junction point;
>   - drawing: 20000 title block.
> - Pins, all upright: two-pin symbols at (x, y) and (x, y+12); the power supply's L and N at (x, y) and (x+6, y), + and − 18 below; the breaker's 1 and 3 above, 2 and 4 21 below; the main contacts' 1 3 5 above, 2 4 6 12 below; the three-wire sensor's output at (x+9, y+6). A timer coil writes its seconds after its pins: `A1#A2#0#3` is 3 s.
> - The LOGO (10202) names no pins and writes the address of the real LOGO after the `#` that ends its record. Along its top edge, 12 to 72 right of its origin: P1, P2, I1-I4, a gap, I5-I8, 6 apart; along its bottom edge, 102 below: Q1-Q4, each with its terminals 1 and 2.
> - Wires join at their ends and at junction points. A wire that reaches the middle of another one, or crosses it, does not join it.
>
> All of it was checked on the twelve class files: every wire ends on a pin, and every circuit reads as drawn.

### Folders

```
src/core/             pure TypeScript + tests
├─ types.ts
├─ json.ts            reading what was saved as JSON or came from a file
├─ geometry.ts        millimetres, DIN module, the class panel layout
├─ layout.ts          the plate the user lays out: adding, moving, stretching rails and ducts
├─ catalog/           circuit-breaker.ts, power-supply.ts, terminal-block.ts, push-button.ts, relay.ts…
├─ assembly.ts        placing devices and running wires
├─ history.ts         the steps to undo and do again
├─ nets.ts            union-find
├─ simulator.ts       the cycle
├─ cade-simu/         CADe_SIMU reader: records, symbols, schematic, circuit
├─ checker/           matching by label, placement, connections, behaviour test
├─ serialization.ts   the saved assembly, its format version and its migrations
├─ routing.ts         wires through the ducts, and moving their bends by hand
├─ workmanship.ts     the review of order and presentation
├─ progress.ts        the best result of each exercise
├─ breakdowns.ts      hidden faults for the fault mode
├─ multimeter.ts      what the multimeter reads between two terminals
├─ logo/              LOGO programs: the blocks and their rules, the scan cycle, editing and saving
└─ work-order.ts      the open work order and how it is saved
src/app/              Angular: panel, plate, device, wire, parts bin, toolbar, multimeter,
                      LOGO editor, work order (schematic, material, result), and the
                      stores (signals)
```

### First tests

They act as the specification of the core:

1. An NO push button with a pilot light at 24 V: the light turns on while the button is pressed and off when it is released.
2. Joining L and N trips the breaker. Joining +V and −V makes the power supply protect itself.
3. The same pilot light lights at 24 V and at 230 V; a 24 V relay coil connected to 230 V burns out.
4. Start-stop with self-holding: K1 stays on after S1 is released and drops out with S0.
5. A 3 s on-delay timer switches at 3 s, not before.
6. A relay that cuts its own coil raises the chattering warning.
7. The checker accepts the same circuit wired as a chain and as a star, accepts any valid contact assignment, and detects two nets joined together.
8. A schematic written in the CADe_SIMU format yields the right devices and nets.

## Roadmap

Each phase leaves something that can already be used.

| Phase | What gets done | Status |
|---|---|---|
| F0 · Panel | Angular project with the core and Vitest. Plate, DIN rails and ducts like the class panel. Parts bin with the breaker, power supply, terminal blocks, push buttons, pilot lights and push-button station. Coloured wires. Save and load | Done |
| F1 · Power | The simulation cycle: you press, the pilot lights turn on, and the protection trips on a short circuit | Done |
| F2 · Relays | Relays with 2 and 3 changeovers, contactor, on-delay and off-delay timers, two-wire sensor. In free mode, circuits 3 to 8 can be built and tested | Done |
| F3a · Work orders | CADe_SIMU reader, SVG schematic, materials, connection and function checker, exam mode, errors marked on the schematic and on the panel | Done |
| F3b · Wiring well | Workmanship review (colours, wires per terminal, terminal blocks and jumpers, ducts), wires along the ducts, guided mode, progress | Done |
| F4 · LOGO | The LOGO on the panel, programmed in a visual block editor like LOGO!Soft (LOGO!Soft's `.lsc` files are encrypted, so they cannot be read), its CADe_SIMU symbol, and checking practices 3.1 and 3.2 | Done |
| F5 · Extras | Multimeter and fault mode, selector switches and limit switch. Reading selectors and limit switches from a `.cad` waits for a schematic that has them; the thermal relay, the motor and offline use were left out | Done |
| Plate layout | Rails and ducts added, moved and stretched freely, ducts of 25, 40 and 60 mm, a plate of any size; saved assemblies move to format 8, and the old lower rail and second duct become the plate they made | Done |
| LOGO blocks | The 63 blocks of LOGO!Soft Comfort V8.3: analog values, clocks, messages, shift registers, variable memory and data log; program format 2 and assembly format 9 | Done |
| Lights and help | Every light works at 24 V and at 230 V, with one double pilot and one amber pilot (assembly format 10); the file actions in the header; each LOGO block explained when it is selected | Done |
| Phone | Levers, zoom and the parts bin work with a finger; the workbench and the LOGO editor fit a phone, upright and on its side; visits counted with Vercel Web Analytics | Done |
| Keeping the work | Deleting a device keeps the plate, and panels that had lost it are rescued; blocked or full storage, unreadable saves and files, imports and unsaved LOGO programs no longer lose work, and an unexpected error says so | Done |
| Measuring what is there | The circuit is solved again on every change, so the multimeter reads the panel as it is; new devices start untouched; removing a faulty wire or device ends the hunt, the probes come off what is gone, and only faults that show are hidden | Done |
| Simulation and checker | Shorts under two breakers trip both instead of cutting the supply; long delays no longer freeze the check, which now pairs every input; short LOGO pulses are seen at ×10; impossible values in a saved LOGO program take their defaults, and jumpers only join terminal blocks | Done |
| Handling | Delete in a drop-down no longer takes the device off; a cancelled gesture puts things back; a wire bent by hand is saved once, and its bends can be taken with a finger; a touchpad zooms as much as it moves; the panel refits when a phone is turned; the LOGO editor is a dialog that keeps the focus and closes with Escape; buttons answer to Space as well as Enter | Done |
| Less weight | No router or forms package, so the first download went from 497 to 408 kB; the device and LOGO editor split into components under the style budget; repeated code kept in one place, unused exports gone, and the page described for search engines and shared links. A finger can slide 7 px and still tap a rail, and a word too long for the LOGO's screen goes on in the next line | Done |
| Undo | Every change to the panel can be undone and done again, with the arrows on the panel or the keyboard; a device that was deleted comes back with its wires, and a wire let go of half way goes back to its place | Done |

## Still to verify on the real panel

The catalog marks terminal numbering as `verified: false` until it is checked against close-up photos of the relay sockets, NP9 push buttons, ND9 pilot lights, push-button station, power supply and breaker. Which LOGO the class panel has, the 230RCE or the 12/24RCE, and how it is fed there, is not known yet. The selectors and the limit switch are generic until the class ones are seen, and so are their CADe_SIMU codes, which no class schematic uses yet. The wire colour code required in class and the dimensions of the plate, rails and ducts are also pending, and so is whether the three-wire sensors are PNP. The timer relay was checked on a photo; its dial has functions A to J, and the simulator offers the two used in class, on-delay and off-delay, without their letters.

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
