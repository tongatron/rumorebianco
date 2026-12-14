import { describe, expect, it } from 'vitest';
import { platformOf } from './install';

describe('platform detection', () => {
  it('recognises phones and tablets', () => {
    expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', 5)).toBe(
      'ios',
    );
    expect(platformOf('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(
      'android',
    );
  });
  it('tells an iPad apart from a Mac', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    expect(platformOf(mac, 5)).toBe('ios');
    expect(platformOf(mac, 0)).toBe('desktop');
  });
});
