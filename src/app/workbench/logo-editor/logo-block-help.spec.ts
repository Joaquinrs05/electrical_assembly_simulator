import { TestBed } from '@angular/core/testing';
import type { BlockKind } from '../../../core';
import { helpOf } from './block-help';
import { LogoBlockHelpComponent } from './logo-block-help';

async function render(kind: BlockKind) {
  const fixture = TestBed.createComponent(LogoBlockHelpComponent);
  fixture.componentRef.setInput('kind', kind);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const all = (selector: string) =>
    [...element.querySelectorAll(selector)].map((found) => found.textContent);
  return { fixture, all };
}

describe('LogoBlockHelpComponent', () => {
  it('says what the block does, what its letters stand for and what its pins are for', async () => {
    const { fixture, all } = await render('latch');
    expect(all('p')).toEqual([helpOf('latch').does, helpOf('latch').sign]);
    expect(all('dt')).toEqual(['S', 'R']);

    fixture.componentRef.setInput('kind', 'hi');
    await fixture.whenStable();
    expect(all('p')).toEqual([helpOf('hi').does, helpOf('hi').sign]);
    expect(all('dl')).toEqual([]);
  });
});
