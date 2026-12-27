/** Offers a text as a file to download. */
export function downloadJson(page: Document, name: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = page.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The file chosen in an input, read; `null` if none was chosen. It empties the input, so the same file can be chosen again. */
export async function readChosen(
  input: HTMLInputElement,
): Promise<{ name: string; bytes: ArrayBuffer } | null> {
  const file = input.files?.item(0);
  if (file === null || file === undefined) {
    return null;
  }
  input.value = '';
  return { name: file.name, bytes: await file.arrayBuffer() };
}
