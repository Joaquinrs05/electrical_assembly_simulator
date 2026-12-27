import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_DEVICE_STATE, IO_COUNT, type DeviceState } from '../../../core';
import { LogoFaceComponent } from './logo-face';

/** A LOGO's front on its own, showing what the test puts in its state. */
@Component({
  imports: [LogoFaceComponent],
  template: `<svg>
    <g app-logo-face part="screen" type="logo-230rce" [state]="state()" />
    <g
      app-logo-face
      part="keys"
      type="logo-230rce"
      [state]="state()"
      (pressed)="keys.push($event.key)"
    />
  </svg>`,
})
class HostComponent {
  readonly state = signal<DeviceState>(DEFAULT_DEVICE_STATE);
  readonly keys: string[] = [];
}

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const rows = () =>
    [...element.querySelectorAll('.logo-row')].map((row) => row.textContent.trim());
  const show = async (message: string) => {
    const logo = { memory: undefined as never, inputs: [], outputs: [], messages: [message] };
    fixture.componentInstance.state.set({ ...DEFAULT_DEVICE_STATE, logo });
    await fixture.whenStable();
  };
  return { fixture, element, rows, show };
}

describe('LogoFaceComponent', () => {
  it('draws every input and output while it has no message, and the keys', async () => {
    const { element } = await render();
    expect(element.querySelectorAll('.logo-bit')).toHaveLength(IO_COUNT.input + IO_COUNT.output);
    expect(element.querySelectorAll('.logo-key.actuator.momentary')).toHaveLength(5);
  });

  it('cuts a message into lines between words', async () => {
    const { rows, show } = await render();
    await show('Depósito lleno al máximo');
    expect(rows()).toEqual(['Depósito lleno al', 'máximo']);
  });

  it('goes on in the next line with a word too long for one, losing none of it', async () => {
    const { rows, show } = await render();
    await show('Electroencefalografista de guardia');
    expect(rows()).toEqual(['Electroencefalogr', 'afista de guardia']);
  });

  it('says which key is pressed', async () => {
    const { fixture, element } = await render();
    element
      .querySelector('[aria-label^="Tecla OK"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(fixture.componentInstance.keys).toEqual(['OK']);
  });
});
