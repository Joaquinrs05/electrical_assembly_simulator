import type { Block, BlockKind, LogoProgram } from './program';

/** How many bytes of the variable memory each network block or converter reads or writes. */
const WRITES: Readonly<Partial<Record<BlockKind, number>>> = {
  'net-output': 1,
  'net-analog-output': 2,
  'int-to-float': 4,
};
const READS: Readonly<Partial<Record<BlockKind, number>>> = {
  'net-input': 1,
  'net-analog-input': 2,
  'float-to-int': 4,
};

/**
 * The blocks in an order where each one comes after those it depends on: the ones that feed its
 * pins, the ones its parameters name, its shift register, and those that write the memory it
 * reads. A feedback loop is cut where the search finds it.
 */
export function evaluationOrder(program: LogoProgram): Block[] {
  const byId = new Map(program.blocks.map((block) => [block.id, block]));
  const order: Block[] = [];
  const seen = new Set<string>();
  const visit = (block: Block): void => {
    if (seen.has(block.id)) {
      return;
    }
    seen.add(block.id);
    const named = [...block.inputs, ...Object.values(block.refs ?? {})].flatMap((id) => {
      const found = id === null ? undefined : byId.get(id);
      return found === undefined ? [] : [found];
    });
    [...named, ...sources(program, block)].forEach(visit);
    order.push(block);
  };
  program.blocks.forEach(visit);
  return order;
}

/** The blocks a block reads without being joined to them. */
function sources(program: LogoProgram, block: Block): Block[] {
  if (block.kind === 'shift-bit') {
    return program.blocks.filter(
      (other) =>
        other.kind === 'shift-register' && other.params['number'] === block.params['number'],
    );
  }
  const length = READS[block.kind];
  if (length === undefined) {
    return [];
  }
  const at = block.params['byte'] ?? 0;
  return program.blocks.filter((other) => {
    const written = WRITES[other.kind];
    const start = other.params['byte'] ?? 0;
    return written !== undefined && start < at + length && at < start + written;
  });
}
