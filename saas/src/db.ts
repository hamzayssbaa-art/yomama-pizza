import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR, DB_PATH } from './config.ts';

export type Role = 'superadmin' | 'owner' | 'staff';
export type PlanId = 'free' | 'pro';
export type OrderStatus = 'new' | 'preparing' | 'baking' | 'ready' | 'delivered' | 'cancelled';
export type MenuKind = 'dough' | 'size' | 'sauce' | 'topping' | 'bake';

export const ORDER_FLOW: OrderStatus[] = ['new', 'preparing', 'baking', 'ready', 'delivered'];
export const ORDER_STATUSES: OrderStatus[] = [...ORDER_FLOW, 'cancelled'];

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Database is not open');
  return db;
}

export function openDb(file = DB_PATH): DatabaseSync {
  if (db) {
    try { db.close(); } catch { /* already closed */ }
    db = null;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  migrate(db);
  return db;
}

export function closeDb() {
  if (!db) return;
  db.close();
  db = null;
}

function migrate(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      custom_domain TEXT UNIQUE,
      default_lang TEXT NOT NULL DEFAULT 'en',
      color_main TEXT NOT NULL,
      color_deep TEXT NOT NULL,
      color_pop TEXT NOT NULL,
      font_display TEXT NOT NULL,
      font_body TEXT NOT NULL,
      logo_url TEXT,
      mama TEXT NOT NULL DEFAULT 'dee',
      currency TEXT NOT NULL DEFAULT 'USD',
      plan TEXT NOT NULL DEFAULT 'free',
      share_pct INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      key TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1,
      allergens TEXT NOT NULL DEFAULT '[]',
      extra TEXT NOT NULL DEFAULT '{}',
      sort INTEGER NOT NULL DEFAULT 0,
      UNIQUE (tenant_id, kind, key)
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      number INTEGER NOT NULL,
      customer_id INTEGER REFERENCES customers(id),
      guest_name TEXT NOT NULL,
      guest_phone TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      how TEXT NOT NULL DEFAULT 'delivery',
      note TEXT,
      pizza_json TEXT NOT NULL,
      price REAL NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      payment_ref TEXT,
      payment_provider TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (tenant_id, number)
    );

    CREATE TABLE IF NOT EXISTS leaderboard (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      recipe_name TEXT NOT NULL,
      player_name TEXT NOT NULL,
      points INTEGER NOT NULL,
      sold INTEGER NOT NULL DEFAULT 0,
      recipe_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY,
      tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      plan TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_menu_tenant ON menu_items(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id, status);
    CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_board_tenant ON leaderboard(tenant_id, points DESC);
    CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
  `);
}

export function now() {
  return Date.now();
}

type SqlVal = string | number | bigint | null;

export function one<T>(sql: string, ...params: SqlVal[]): T | undefined {
  return getDb().prepare(sql).get(...params) as T | undefined;
}

export function all<T>(sql: string, ...params: SqlVal[]): T[] {
  return getDb().prepare(sql).all(...params) as T[];
}

export function run(sql: string, ...params: SqlVal[]) {
  return getDb().prepare(sql).run(...params);
}

export type TenantRow = {
  id: number;
  slug: string;
  name_en: string;
  name_ar: string;
  custom_domain: string | null;
  default_lang: string;
  color_main: string;
  color_deep: string;
  color_pop: string;
  font_display: string;
  font_body: string;
  logo_url: string | null;
  mama: string;
  currency: string;
  plan: PlanId;
  share_pct: number;
  status: string;
  created_at: number;
};

export type UserRow = {
  id: number;
  tenant_id: number | null;
  email: string;
  password_hash: string;
  role: Role;
  name: string;
  created_at: number;
};

export type MenuRow = {
  id: number;
  tenant_id: number;
  kind: MenuKind;
  key: string;
  name_en: string;
  name_ar: string;
  price: number;
  available: number;
  allergens: string;
  extra: string;
  sort: number;
};

export type OrderRow = {
  id: number;
  tenant_id: number;
  number: number;
  customer_id: number | null;
  guest_name: string;
  guest_phone: string | null;
  status: OrderStatus;
  how: string;
  note: string | null;
  pizza_json: string;
  price: number;
  payment_status: string;
  payment_ref: string | null;
  payment_provider: string | null;
  created_at: number;
  updated_at: number;
};

export function tenantBySlug(slug: string) {
  return one<TenantRow>('SELECT * FROM tenants WHERE slug = ? AND status = ?', slug, 'active');
}

export function tenantById(id: number) {
  return one<TenantRow>('SELECT * FROM tenants WHERE id = ?', id);
}

export function tenantByHost(host: string) {
  const h = host.toLowerCase().replace(/:\d+$/, '');
  return one<TenantRow>(
    'SELECT * FROM tenants WHERE status = ? AND (custom_domain = ? OR slug || \'.\' || ? = ?)',
    'active', h, process.env.TENANT_BASE_DOMAIN || 'localhost', h
  );
}

export function menuFor(tenantId: number) {
  return all<MenuRow>('SELECT * FROM menu_items WHERE tenant_id = ? ORDER BY kind, sort, id', tenantId);
}

export function nextOrderNumber(tenantId: number) {
  const row = one<{ n: number }>('SELECT COALESCE(MAX(number), 100) AS n FROM orders WHERE tenant_id = ?', tenantId);
  return (row?.n || 100) + 1;
}

export function ordersThisMonth(tenantId: number) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const row = one<{ n: number }>(
    'SELECT COUNT(*) AS n FROM orders WHERE tenant_id = ? AND created_at >= ? AND status != ?',
    tenantId, start.getTime(), 'cancelled'
  );
  return row?.n || 0;
}

export function staffCount(tenantId: number) {
  const row = one<{ n: number }>('SELECT COUNT(*) AS n FROM users WHERE tenant_id = ?', tenantId);
  return row?.n || 0;
}

export function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
