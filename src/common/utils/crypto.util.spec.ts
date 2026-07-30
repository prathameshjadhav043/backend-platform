import {
  generateOtp,
  generateSecureToken,
  hashToken,
} from './crypto.util';

describe('crypto.util', () => {
  it('hashes tokens deterministically with sha256', () => {
    const a = hashToken('refresh-token-value');
    const b = hashToken('refresh-token-value');
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('generates numeric OTPs of requested length', () => {
    const otp = generateOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('generates unique secure tokens', () => {
    const t1 = generateSecureToken();
    const t2 = generateSecureToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThan(16);
  });
});
