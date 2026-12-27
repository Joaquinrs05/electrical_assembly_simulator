import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PushButtonComponent } from './push-button';

/** A push button on its own, noting what it is told. */
@Component({
  imports: [PushButtonComponent],
  template: `<svg>
    <g
      app-push-button
      color="red"
      name="Paro de S1"
      [face]="{ x: 19, y: 29, size: 22, corner: 11 }"
      [held]="held()"
      (down)="seen.push('down')"
      (up)="seen.push('up')"
    />
  </svg>`,
})
class HostComponent {
  readonly held = signal(false);
  readonly seen: string[] = [];
}

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const key = () => (fixture.nativeElement as HTMLElement).querySelector('rect');
  return { fixture, key };
}

describe('PushButtonComponent', () => {
  it('keeps the classes the panel finds it by, and shows that it is held', async () => {
    const { fixture, key } = await render();
    expect(key()?.getAttribute('class')?.split(' ')).toEqual(
      expect.arrayContaining(['button', 'red', 'actuator', 'momentary']),
    );
    expect(key()?.getAttribute('aria-label')).toBe('Paro de S1');
    fixture.componentInstance.held.set(true);
    await fixture.whenStable();
    expect(key()?.classList.contains('pressed')).toBe(true);
  });

  it('goes down and up with a pointer and with Space', async () => {
    const { fixture, key } = await render();
    for (const type of ['pointerdown', 'pointerup', 'pointerdown', 'pointercancel']) {
      key()?.dispatchEvent(new Event(type));
    }
    for (const type of ['keydown', 'keyup']) {
      key()?.dispatchEvent(new KeyboardEvent(type, { key: ' ' }));
    }
    expect(fixture.componentInstance.seen).toEqual(['down', 'up', 'down', 'up', 'down', 'up']);
  });
});
