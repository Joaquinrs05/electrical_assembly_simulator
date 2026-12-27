import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_DEVICE_STATE, deviceDef, type DeviceSettings } from '../../../core';
import { TimerFaceComponent } from './timer-face';

/** A timer relay's front on its own, with the settings the test puts in it. */
@Component({
  imports: [TimerFaceComponent],
  template: `<svg><g app-timer-face [def]="def" [state]="state" [settings]="settings()" /></svg>`,
})
class HostComponent {
  readonly def = deviceDef('timer');
  readonly state = DEFAULT_DEVICE_STATE;
  readonly settings = signal<DeviceSettings | undefined>(undefined);
}

describe('TimerFaceComponent', () => {
  it('shows the delay and the function set on the relay, with the dial on it', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const printed = () => [...element.querySelectorAll('text')].map((t) => t.textContent.trim());
    const pointer = () => element.querySelector('.dial-pointer')?.getAttribute('x2');
    expect(printed()).toEqual(['Un', 'R', '3 s', 'Conexión']);
    const before = pointer();

    fixture.componentInstance.settings.set({ delayS: 7.5, mode: 'off-delay' });
    await fixture.whenStable();
    expect(printed()).toEqual(['Un', 'R', '7,5 s', 'Desconexión']);
    expect(pointer()).not.toBe(before);
  });
});
