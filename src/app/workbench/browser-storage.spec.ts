import { TestBed } from '@angular/core/testing';
import { BrowserStorage } from './browser-storage';

describe('BrowserStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads nothing and says it cannot save when the browser blocks its storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const storage = TestBed.inject(BrowserStorage);
    expect(storage.read('a key')).toBeNull();
    expect(storage.failed()).toBe(false);
    storage.write('a key', 'a text');
    expect(storage.failed()).toBe(true);
  });
});
