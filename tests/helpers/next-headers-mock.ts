import { AsyncLocalStorage } from 'node:async_hooks';

export type CookieStoreContext = {
  cookies: Map<string, string>;
  setCookieHeaders: string[];
};

export const cookieStorage = new AsyncLocalStorage<CookieStoreContext>();

export function parseCookieHeader(header: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) return map;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (name) {
      map.set(name, decodeURIComponent(value));
    }
  }
  return map;
}

function serializeSetCookie(
  name: string,
  value: string,
  options?: {
    httpOnly?: boolean;
    sameSite?: 'lax' | 'strict' | 'none' | boolean;
    secure?: boolean;
    path?: string;
    maxAge?: number;
  },
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options?.path ?? '/'}`);
  if (options?.maxAge !== undefined) {
    parts.push(`Max-Age=${options.maxAge}`);
  }
  if (options?.httpOnly) {
    parts.push('HttpOnly');
  }
  if (options?.sameSite) {
    const sameSite =
      typeof options.sameSite === 'string'
        ? options.sameSite.charAt(0).toUpperCase() + options.sameSite.slice(1)
        : 'Lax';
    parts.push(`SameSite=${sameSite}`);
  }
  if (options?.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function cookies() {
  const ctx = cookieStorage.getStore();
  return {
    get: (name: string) => {
      const value = ctx?.cookies.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    getAll: () => {
      if (!ctx) return [];
      return Array.from(ctx.cookies.entries()).map(([name, value]) => ({ name, value }));
    },
    set: (
      name: string,
      value: string,
      options?: {
        httpOnly?: boolean;
        sameSite?: 'lax' | 'strict' | 'none' | boolean;
        secure?: boolean;
        path?: string;
        maxAge?: number;
      },
    ) => {
      if (!ctx) return;
      ctx.cookies.set(name, value);
      ctx.setCookieHeaders.push(serializeSetCookie(name, value, options));
    },
    delete: (name: string) => {
      if (!ctx) return;
      ctx.cookies.delete(name);
      ctx.setCookieHeaders.push(`${name}=; Path=/; Max-Age=0; HttpOnly`);
    },
  };
}
