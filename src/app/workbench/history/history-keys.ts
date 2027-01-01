/**
 * What a key asks of the history: Ctrl+Z undoes, and Ctrl+Shift+Z or Ctrl+Y does it again. On a
 * Mac it is Cmd.
 */
export function historyKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === 'z') {
    return event.shiftKey ? 'redo' : 'undo';
  }
  return key === 'y' ? 'redo' : null;
}
