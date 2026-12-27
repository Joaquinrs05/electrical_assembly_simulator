import { Component, computed, input } from '@angular/core';
import {
  delayOf,
  modeOf,
  timerSwitched,
  type DeviceDef,
  type DeviceSettings,
  type DeviceState,
} from '../../../core';

/** The timer dial goes from 0 to 10 s over three quarters of a turn, like the real potentiometers. */
const DIAL = { cx: 9, cy: 34, length: 4.6, fullScaleS: 10, sweepDeg: 270 };

/** A timer relay's lights, the dial of its delay and the function it is set to. */
@Component({
  selector: 'g[app-timer-face]',
  templateUrl: './timer-face.html',
  styleUrl: './timer-face.scss',
})
export class TimerFaceComponent {
  readonly def = input.required<DeviceDef>();
  readonly state = input.required<DeviceState>();
  readonly settings = input<DeviceSettings | undefined>(undefined);

  /** The delay and function, the supply and contacts, and where the dial points. */
  protected readonly face = computed(() => {
    const timer = this.def().timer;
    if (timer === undefined) {
      return null;
    }
    const delayS = delayOf(timer, this.settings());
    const angle =
      ((Math.min(delayS, DIAL.fullScaleS) / DIAL.fullScaleS) * DIAL.sweepDeg - 135) *
      (Math.PI / 180);
    return {
      delay: String(delayS).replace('.', ','),
      onDelay: modeOf(timer, this.settings()) === 'on-delay',
      energized: this.state().energized.includes(timer.supply),
      switched: timerSwitched(timer, this.state(), this.settings()),
      pointer: {
        x: DIAL.cx + DIAL.length * Math.sin(angle),
        y: DIAL.cy - DIAL.length * Math.cos(angle),
      },
    };
  });
}
