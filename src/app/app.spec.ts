import { TestBed } from '@angular/core/testing';
import { START_STOP } from '../core/cade-simu/test-cad';
import { App } from './app';
import { ASSEMBLY_STORAGE } from './workbench/browser-storage';
import { FRAME_SCHEDULER } from './workbench/frame-scheduler';
import { SimulationStore } from './workbench/simulation-store';
import { WorkOrderStore } from './workbench/work-order/work-order-store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: ASSEMBLY_STORAGE, useValue: null },
        { provide: FRAME_SCHEDULER, useValue: null },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the title in Spanish', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toBe('Simulador de montaje de paneles');
  });

  it('puts the workbench in the page, with no router in between', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('main > app-workbench-page')).not.toBeNull();
  });

  it('says what is being built: free mode, or the open work order and its mode', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const bench = () => (fixture.nativeElement as HTMLElement).querySelector('.bench')?.textContent;
    expect(bench()).toBe('Panel de clase, modo libre');
    const orders = TestBed.inject(WorkOrderStore);
    orders.openText('Marcha-paro.cad', START_STOP);
    orders.setMode('exam');
    await fixture.whenStable();
    expect(bench()).toBe('Orden de trabajo «Marcha-paro», examen');
  });

  it('keeps the file actions in the header, and none that changes the panel while it has power', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const buttons = () =>
      [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          'header button',
        ),
      ].map((button) => [button.textContent.trim(), button.disabled]);
    expect(buttons().map(([name]) => name)).toEqual([
      'Archivo',
      'Abrir esquema',
      'Importar',
      'Exportar',
      'Vaciar panel',
    ]);
    TestBed.inject(SimulationStore).togglePower();
    await fixture.whenStable();
    expect(buttons().filter(([, disabled]) => disabled === true)).toEqual([
      ['Importar', true],
      ['Vaciar panel', true],
    ]);
  });
});
