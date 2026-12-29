import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, '..');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || 'data');
export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'saas.db');
export const PORT = Number(process.env.PORT || 3000);
export const HOST = process.env.HOST || '0.0.0.0';
export const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me';
export const PAYMENTS = (process.env.PAYMENTS || 'mock').toLowerCase();
export const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
export const TENANT_BASE_DOMAIN = process.env.TENANT_BASE_DOMAIN || 'localhost';
export const COOKIE_NAME = 'ym_session';
