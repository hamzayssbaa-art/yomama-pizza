import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.ts';
import { closeDb, openDb } from '../src/db.ts';
import { seed } from '../src/seed.ts';

export async function withServer(fn: (base: string) => Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ym-saas-'));
  process.env.DB_PATH = path.join(dir, 'test.db');
  process.env.JWT_SECRET = 'test-secret';
  process.env.PAYMENTS = 'mock';
  openDb(process.env.DB_PATH);
  seed(true);
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function login(base: string, email: string, password: string) {
  const res = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json() as { token: string; user: { tenantId: number } };
  if (!res.ok) throw new Error('login failed');
  return data;
}

export function auth(token: string) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export const samplePizza = {
  dough: 'classic',
  size: 'm',
  sauce: 'red',
  tops: ['cheese', 'olive'],
  bake: 'golden',
  cuts: 4,
  name: 'Test pie',
  pts: 500,
  gold: 4,
};
