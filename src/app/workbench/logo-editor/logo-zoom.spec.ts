import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LogoZoomComponent } from './logo-zoom';

/** The zoom buttons on their own, noting what they ask for. */
@Component({
  imports: [LogoZoomComponent],
  template: `<app-logo-zoom
    [percent]="150"
    (step)="asked.push($event)"
    (normal)="asked.push(0)"
  />`,
})
class HostComponent {
  readonly asked: number[] = [];
}

describe('LogoZoomComponent', () => {
  it('asks for a step out, the normal size or a step in, and says the zoom it is at', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons[1]?.textContent.trim()).toBe('150 %');
    for (const button of buttons) {
      button.click();
    }
    expect(fixture.componentInstance.asked).toEqual([-1, 0, 1]);
  });
});
