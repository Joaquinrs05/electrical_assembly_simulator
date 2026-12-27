/** Files chosen in an `<input type=file>`, for specs: jsdom cannot pick one. */
export interface FakeFile {
  readonly name: string;
  readonly arrayBuffer: () => Promise<ArrayBuffer>;
}

export function textFile(name: string, text: string): FakeFile {
  const bytes = new TextEncoder().encode(text).buffer;
  return { name, arrayBuffer: () => Promise.resolve(bytes) };
}

export function brokenFile(name: string): FakeFile {
  return { name, arrayBuffer: () => Promise.reject(new DOMException('Gone', 'NotFoundError')) };
}

/** Chooses a file in the input, and waits until it has been read. */
export async function choose(input: HTMLInputElement | null, file: FakeFile): Promise<void> {
  if (input === null) {
    throw new Error('No file input.');
  }
  Object.defineProperty(input, 'files', { value: { item: () => file }, configurable: true });
  input.dispatchEvent(new Event('change'));
  await new Promise((resolve) => setTimeout(resolve));
}
