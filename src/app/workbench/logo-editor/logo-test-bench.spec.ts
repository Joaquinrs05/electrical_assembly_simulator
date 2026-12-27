import { TestBed } from '@angular/core/testing';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { LogoTestBench } from './logo-test-bench';
import { PULSE_COUNTER } from './test-pulses';

describe('LogoTestBench', () => {
  it('still sees every pulse of 0.1 s when the frames are long', () => {
    const frames: ((timeMs: number) => void)[] = [];
    const scheduler = {
      request: (callback: (timeMs: number) => void) => frames.push(callback),
      cancel: () => undefined,
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FRAME_SCHEDULER, useValue: scheduler }],
    });
    const bench = TestBed.inject(LogoTestBench);
    bench.start(PULSE_COUNTER);
    // The first frame sets the clock going; eight frames of 0.24 s make 1.92 s.
    for (let frame = 0; frame <= 8; frame++) {
      frames[frame]?.(1000 + 240 * frame);
    }
    expect(bench.outputs().slice(0, 2)).toEqual([true, false]);
  });
});
