import { TestBed } from '@angular/core/testing';
import { START_STOP } from '../core/cade-simu/test-cad';
import { App } from './app';
import { ASSEMBLY_STORAGE } from './workbench/assembly-store';
import { WorkOrderStore } from './workbench/work-order/work-order-store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: ASSEMBLY_STORAGE, useValue: null }],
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
});
