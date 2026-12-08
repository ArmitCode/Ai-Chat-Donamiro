import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'mcp_workspace';
function secret() {
  const value = process.env.WORKSPACE_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error('WORKSPACE_SESSION_SECRET must be set to a random value of at least 32 characters.');
  return value;
}
function sign(id: string) { return createHmac('sha256', secret()).update(id).digest('hex'); }
function valid(value: string) {
  const [id, signature] = value.split('.');
  if (!id || !signature || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const expected = Buffer.from(sign(id), 'hex');
  let actual: Buffer;
  try { actual = Buffer.from(signature, 'hex'); } catch { return null; }
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? id : null;
}

export async function getWorkspaceId() {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  const existingId = existing ? valid(existing) : null;
  if (existingId) return existingId;
  const id = randomUUID();
  jar.set(COOKIE, `${id}.${sign(id)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
    path: '/', maxAge: 60 * 60 * 24 * 365 * 2,
  });
  return id;
}
