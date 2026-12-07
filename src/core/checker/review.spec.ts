import { describe, expect, it } from 'vitest';
import { START_STOP } from '../cade-simu/test-cad';
import { circuitOf, startStopPanel } from './test-check';
import { reviewAssembly } from './review';

describe('reviewAssembly', () => {
  it('says a panel that works as drawn but has no earth is untidy, and why', () => {
    const result = reviewAssembly(circuitOf(START_STOP), startStopPanel());
    expect(result.verdict).toBe('untidy');
    expect(result.issues).toContainEqual({
      kind: 'workmanship',
      issue: { kind: 'no-earth', device: 'V1' },
    });
  });

  it('passes the same panel with its earth wired in green-yellow', () => {
    const earthed = startStopPanel();
    const panel = {
      ...earthed,
      wires: [
        ...earthed.wires,
        {
          id: 'pe',
          from: { device: 'feed', terminal: 'PE' },
          to: { device: 'V1', terminal: 'PE' },
          color: 'green-yellow' as const,
        },
      ],
    };
    const result = reviewAssembly(circuitOf(START_STOP), panel);
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });

  it('keeps a worse verdict when the panel does not work', () => {
    const broken = startStopPanel({ without: [['K1:24', 'H1:X1']] });
    expect(reviewAssembly(circuitOf(START_STOP), broken).verdict).toBe('does-not-work');
  });
});
