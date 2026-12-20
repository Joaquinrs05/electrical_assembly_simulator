/** The LOGO's variable memory (VM): the bytes written so far, by address; the rest are 0. */
export type VariableMemory = Readonly<Record<string, number>>;

/**
 * The variable memory during one cycle. Network blocks and the float converters read and write
 * it by address, and share its bytes: VW0 is the bytes 0 and 1, and V0.3 a bit of the first.
 */
export class MemoryBank {
  private readonly bytes: Map<number, number>;

  constructor(saved: VariableMemory) {
    this.bytes = new Map(Object.entries(saved).map(([at, value]) => [Number(at), value]));
  }

  readBit(byte: number, bit: number): boolean {
    return ((this.read(byte) >> bit) & 1) === 1;
  }

  writeBit(byte: number, bit: number, on: { readonly value: boolean }): void {
    const others = this.read(byte) & ~(1 << bit);
    this.bytes.set(byte, on.value ? others | (1 << bit) : others);
  }

  /** A signed 16-bit word, its high byte first as in the LOGO. */
  readWord(byte: number): number {
    return this.view(byte, 2).getInt16(0);
  }

  writeWord(byte: number, value: number): void {
    const view = new DataView(new ArrayBuffer(2));
    view.setInt16(0, value);
    this.store(byte, view);
  }

  /** A 32-bit float. */
  readFloat(byte: number): number {
    return this.view(byte, 4).getFloat32(0);
  }

  writeFloat(byte: number, value: number): void {
    const view = new DataView(new ArrayBuffer(4));
    view.setFloat32(0, value);
    this.store(byte, view);
  }

  saved(): VariableMemory {
    return Object.fromEntries(this.bytes);
  }

  private read(byte: number): number {
    return this.bytes.get(byte) ?? 0;
  }

  private view(byte: number, length: number): DataView {
    const view = new DataView(new ArrayBuffer(length));
    for (let index = 0; index < length; index++) {
      view.setUint8(index, this.read(byte + index));
    }
    return view;
  }

  private store(byte: number, view: DataView): void {
    for (let index = 0; index < view.byteLength; index++) {
      this.bytes.set(byte + index, view.getUint8(index));
    }
  }
}
