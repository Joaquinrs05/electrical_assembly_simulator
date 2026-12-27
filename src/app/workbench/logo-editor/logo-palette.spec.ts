import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { BlockKind } from '../../../core';
import { LogoPaletteComponent } from './logo-palette';

/** The palette on its own, noting the blocks chosen from it. */
@Component({
  imports: [LogoPaletteComponent],
  template: `<app-logo-palette [open]="open()" (chosen)="chosen.push($event)" />`,
})
class HostComponent {
  readonly open = signal(false);
  readonly chosen: BlockKind[] = [];
}

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const names = () => [...element.querySelectorAll('button')].map((b) => b.textContent.trim());
  const search = async (text: string) => {
    const field = element.querySelector('input');
    if (field !== null) {
      field.value = text;
      field.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  };
  return { fixture, element, names, search };
}

describe('LogoPaletteComponent', () => {
  it('lists the blocks and says which one is chosen', async () => {
    const { fixture, element, names } = await render();
    expect(names()).toContain('NOT');
    [...element.querySelectorAll('button')].find((b) => b.textContent.trim() === 'NOT')?.click();
    expect(fixture.componentInstance.chosen).toEqual(['not']);
  });

  it('keeps what matches the search, without minding accents, and says when nothing does', async () => {
    const { element, names, search } = await render();
    await search('conexion con memoria');
    expect(names()).toEqual(['Retardo a la conexión con memoria']);
    await search('zzz');
    expect(element.querySelector('.help')?.textContent).toBe('Ningún bloque se llama así.');
  });

  it('is marked while it is unfolded over the canvas', async () => {
    const { fixture, element } = await render();
    const palette = () => element.querySelector('.palette')?.classList;
    expect(palette()?.contains('open')).toBe(false);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    expect(palette()?.contains('open')).toBe(true);
  });
});
