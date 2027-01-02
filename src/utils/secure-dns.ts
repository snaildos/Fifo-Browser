/* Copyright (c) 2021-2022 SnailDOS */

// DNS-over-HTTPS choices. Kept apart from Electron so it can be tested, and
// shared with the settings page.

export type SecureDnsMode =
  'automatic' | 'cloudflare' | 'google' | 'quad9' | 'custom' | 'off';

export type SecureDnsState = 'active' | 'inactive' | 'failed' | 'unknown';

export interface ISecureDnsStatus {
  state: SecureDnsState;
  mode: SecureDnsMode;
}

export const SECURE_DNS_SERVERS: { [key: string]: string } = {
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google: 'https://dns.google/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',
};

export const isDohAddress = (address: string): boolean => {
  if (!address || /\s/.test(address)) return false;

  try {
    // The optional {?dns} marks where the query goes.
    const url = new URL(address.replace('{?dns}', ''));
    return url.protocol === 'https:' && !!url.hostname;
  } catch (e) {
    return false;
  }
};

export const getResolverOptions = (
  mode: SecureDnsMode,
  customAddress: string,
): {
  secureDnsMode: 'off' | 'automatic' | 'secure';
  secureDnsServers: string[];
} => {
  if (mode === 'off') return { secureDnsMode: 'off', secureDnsServers: [] };

  const server =
    mode === 'custom'
      ? isDohAddress(customAddress) && customAddress
      : SECURE_DNS_SERVERS[mode];

  // "secure" never falls back to unencrypted lookups.
  return server
    ? { secureDnsMode: 'secure', secureDnsServers: [server] }
    : { secureDnsMode: 'automatic', secureDnsServers: [] };
};

// Reads a Chromium network log to see how one lookup of a host was made.
export const wasLookupEncrypted = (log: any, host: string): boolean => {
  const types = log.constants.logEventTypes;

  const jobs = new Set(
    log.events
      .filter(
        (x: any) =>
          x.type === types.HOST_RESOLVER_MANAGER_JOB &&
          x.params?.host?.startsWith(`${host}:`),
      )
      .map((x: any) => x.source.id),
  );
  const events = log.events.filter((x: any) => jobs.has(x.source.id));

  const encrypted = events.some(
    (x: any) =>
      x.type === types.HOST_RESOLVER_DNS_TASK && x.params?.secure === true,
  );
  // Any other route means the name was also sent unencrypted.
  const plain = events.some(
    (x: any) =>
      x.type === types.HOST_RESOLVER_SYSTEM_TASK ||
      (x.type === types.HOST_RESOLVER_DNS_TASK && x.params?.secure === false),
  );

  return encrypted && !plain;
};
