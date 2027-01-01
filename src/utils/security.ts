/* Copyright (c) 2021-2022 SnailDOS */

export type SecurityState = 'secure' | 'insecure' | 'none';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

// For a page that loaded. Certificate errors stop a page from loading.
export const getSecurityState = (url: string): SecurityState => {
  try {
    const { protocol, hostname } = new URL(url);

    if (protocol === 'https:') return 'secure';
    // Traffic to this computer never crosses the network.
    if (protocol === 'http:' && !LOCAL_HOSTS.includes(hostname)) {
      return 'insecure';
    }
  } catch (e) {
    // Not a URL.
  }

  return 'none';
};
