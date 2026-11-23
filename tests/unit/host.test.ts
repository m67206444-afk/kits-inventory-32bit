import { describe, expect, it } from 'vitest';
import { MISDIRECTED_MESSAGE, isAllowedHost } from '@/lib/host';

describe('Host allowlist (DNS-rebinding protection)', () => {
  it.each(['127.0.0.1:47321', 'localhost:3000', '[::1]:47321', '127.0.0.1', 'LOCALHOST:3000'])('accepts the local address %s', (host) => {
    expect(isAllowedHost(host, undefined)).toBe(true);
  });

  it.each(['attacker.example:47321', 'evil.com', '127.0.0.1.evil.com:47321', 'localhost.evil.com', '', null])(
    'rejects %s (a rebound or foreign hostname)',
    (host) => {
      expect(isAllowedHost(host, undefined)).toBe(false);
    },
  );

  it('accepts hostnames configured for a server deployment', () => {
    expect(isAllowedHost('kits-server:3000', 'kits-server, 10.0.0.5')).toBe(true);
    expect(isAllowedHost('10.0.0.5:3000', 'kits-server, 10.0.0.5')).toBe(true);
    expect(isAllowedHost('attacker.example:3000', 'kits-server, 10.0.0.5')).toBe(false);
  });

  it('tells a refused server user (Docker / LAN) how to allow their hostname, in Hebrew', () => {
    expect(MISDIRECTED_MESSAGE).toContain('ALLOWED_HOSTS');
    expect(MISDIRECTED_MESSAGE).toMatch(/[֐-׿]/);
  });
});
