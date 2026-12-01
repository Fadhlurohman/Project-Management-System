import { cookies } from 'next/headers';

export const SESSION_COOKIE_NAME = 'taskora_session';
export const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type SessionPayload = {
  userId: string;
  email: string;
  exp: number;
};

function getAuthSecret(): string {
  const secret = process.env['AUTH_SECRET'];
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET environment variable must be set and at least 16 characters long.');
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

/**
 * Create a signed HS256 JWT session token using Web Crypto (works in Node.js and Proxy/Edge).
 */
export async function signSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
): Promise<string> {
  const encoder = new TextEncoder();
  const headerPart = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const exp = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const bodyPart = toBase64Url(encoder.encode(JSON.stringify({ ...payload, exp })));
  const signingInput = `${headerPart}.${bodyPart}`;

  const key = await importHmacKey(getAuthSecret(), 'sign');
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const signaturePart = toBase64Url(new Uint8Array(signature));

  return `${signingInput}.${signaturePart}`;
}

/**
 * Verify a signed HS256 JWT session token and return its payload if valid and unexpired.
 */
export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const [headerPart, bodyPart, signaturePart] = parts;
    if (!headerPart || !bodyPart || !signaturePart) {
      return null;
    }

    const encoder = new TextEncoder();
    const key = await importHmacKey(getAuthSecret(), 'verify');
    const signatureBytes = fromBase64Url(signaturePart);
    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes.buffer as ArrayBuffer,
      encoder.encode(`${headerPart}.${bodyPart}`),
    );

    if (!isValid) {
      return null;
    }

    const payloadJson = new TextDecoder().decode(fromBase64Url(bodyPart));
    const payload = JSON.parse(payloadJson) as Partial<SessionPayload>;

    if (
      typeof payload.userId !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      userId: payload.userId,
      email: payload.email,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Issue a signed session cookie for the authenticated user.
 */
export async function setSessionCookie(user: { id: string; email: string }): Promise<void> {
  const token = await signSessionToken({ userId: user.id, email: user.email });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env['NODE_ENV'] === 'production',
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  });
}

/**
 * Remove the session cookie on logout.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Read and verify the current request's session cookie.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}
