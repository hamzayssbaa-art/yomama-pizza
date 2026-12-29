import { hashPassword } from './crypto.ts';
import { cloneMenu, type CatalogItem } from './catalog.ts';
import {
  all, closeDb, ensureDataDir, getDb, now, one, openDb, run, type TenantRow,
} from './db.ts';

type SeedTenant = {
  slug: string;
  name_en: string;
  name_ar: string;
  default_lang: 'en' | 'ar';
  color_main: string;
  color_deep: string;
  color_pop: string;
  font_display: string;
  font_body: string;
  mama: string;
  currency: string;
  plan: 'free' | 'pro';
  share_pct: number;
  ownerEmail: string;
  ownerName: string;
  staffEmail: string;
  menu: CatalogItem[];
  board: { recipe_name: string; player_name: string; points: number; sold: number; recipe: object }[];
};

const DEMO_PASSWORD = 'pizza123';
const ADMIN_PASSWORD = 'admin123';

const tenants: SeedTenant[] = [
  {
    slug: 'yo-mama',
    name_en: 'Yo Mama Pizza',
    name_ar: 'بيتزا يو ماما',
    default_lang: 'en',
    color_main: '#e0261c',
    color_deep: '#a3130d',
    color_pop: '#ffc928',
    font_display: 'Lilita One',
    font_body: 'Nunito',
    mama: 'dee',
    currency: 'USD',
    plan: 'pro',
    share_pct: 5,
    ownerEmail: 'owner@yomama.demo',
    ownerName: 'Mama Dee',
    staffEmail: 'staff@yomama.demo',
    menu: cloneMenu(),
    board: [
      { recipe_name: 'The Midnight Nonna', player_name: 'Sample player A', points: 688, sold: 41, recipe: { dough: 'thin', size: 'l', sauce: 'white', tops: ['cheese', 'mushroom', 'onion', 'basil'], bake: 'golden', cuts: 4 } },
      { recipe_name: 'Garden Fight', player_name: 'Sample player B', points: 654, sold: 28, recipe: { dough: 'wheat', size: 'm', sauce: 'pesto', tops: ['cheese', 'pepper', 'olive', 'onion'], bake: 'light', cuts: 4 } },
      { recipe_name: 'Honk If Saucy', player_name: 'Sample player C', points: 611, sold: 19, recipe: { dough: 'classic', size: 'x', sauce: 'bbq', tops: ['cheese', 'pepperoni', 'pineapple'], bake: 'well', cuts: 5 } },
    ],
  },
  {
    slug: 'dar-zitoun',
    name_en: 'Dar Zitoun',
    name_ar: 'دار الزيتون',
    default_lang: 'ar',
    color_main: '#0b6b45',
    color_deep: '#064e32',
    color_pop: '#e8c547',
    font_display: 'Lalezar',
    font_body: 'Cairo',
    mama: 'zohra',
    currency: 'MAD',
    plan: 'free',
    share_pct: 8,
    ownerEmail: 'owner@zitoun.demo',
    ownerName: 'Lalla Zohra',
    staffEmail: 'staff@zitoun.demo',
    menu: cloneMenu({
      'size:s': { price: 35 },
      'size:m': { price: 48 },
      'size:l': { price: 62 },
      'size:x': { price: 78 },
      'dough:wheat': { price: 4 },
      'sauce:pesto': { available: false },
      'sauce:white': { price: 3 },
      'topping:pepperoni': { price: 8, name_en: 'Beef pepperoni', name_ar: 'بيبروني بقري' },
      'topping:chicken': { price: 10 },
      'topping:olive': { price: 5, name_en: 'Moroccan olives', name_ar: 'زيتون مغربي' },
      'topping:pineapple': { available: false },
      'topping:basil': { price: 3 },
      'topping:mushroom': { price: 6 },
      'topping:cheese': { price: 4 },
    }),
    board: [
      { recipe_name: 'زيتونة الليل', player_name: 'ضيف أ', points: 702, sold: 17, recipe: { dough: 'wheat', size: 'l', sauce: 'red', tops: ['cheese', 'olive', 'onion', 'basil'], bake: 'golden', cuts: 4 } },
      { recipe_name: 'حرّة فاس', player_name: 'ضيف ب', points: 640, sold: 11, recipe: { dough: 'classic', size: 'm', sauce: 'bbq', tops: ['cheese', 'pepper', 'chicken'], bake: 'well', cuts: 4 } },
    ],
  },
];

function insertMenu(tenantId: number, menu: CatalogItem[]) {
  const stmt = getDb().prepare(`
    INSERT INTO menu_items (tenant_id, kind, key, name_en, name_ar, price, available, allergens, extra, sort)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of menu) {
    stmt.run(
      tenantId, item.kind, item.key, item.name_en, item.name_ar, item.price,
      item.available === false ? 0 : 1,
      JSON.stringify(item.allergens || []),
      JSON.stringify(item.extra || {}),
      item.sort
    );
  }
}

export function seedIfEmpty() {
  const row = one<{ n: number }>('SELECT COUNT(*) AS n FROM tenants');
  if ((row?.n || 0) > 0) return false;
  seed(true);
  return true;
}

export function seed(force = false) {
  ensureDataDir();
  if (!force) {
    const row = one<{ n: number }>('SELECT COUNT(*) AS n FROM tenants');
    if ((row?.n || 0) > 0) return;
  } else {
    getDb().exec(`
      DELETE FROM invoices;
      DELETE FROM leaderboard;
      DELETE FROM orders;
      DELETE FROM customers;
      DELETE FROM menu_items;
      DELETE FROM users;
      DELETE FROM tenants;
    `);
  }

  const t = now();
  run(
    `INSERT INTO users (tenant_id, email, password_hash, role, name, created_at)
     VALUES (NULL, ?, ?, 'superadmin', ?, ?)`,
    'admin@platform.demo', hashPassword(ADMIN_PASSWORD), 'Platform admin', t
  );

  for (const shop of tenants) {
    run(
      `INSERT INTO tenants (
        slug, name_en, name_ar, default_lang, color_main, color_deep, color_pop,
        font_display, font_body, mama, currency, plan, share_pct, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      shop.slug, shop.name_en, shop.name_ar, shop.default_lang,
      shop.color_main, shop.color_deep, shop.color_pop,
      shop.font_display, shop.font_body, shop.mama, shop.currency,
      shop.plan, shop.share_pct, t
    );
    const tenant = one<TenantRow>('SELECT * FROM tenants WHERE slug = ?', shop.slug)!;
    insertMenu(tenant.id, shop.menu);
    run(
      `INSERT INTO users (tenant_id, email, password_hash, role, name, created_at) VALUES (?, ?, ?, 'owner', ?, ?)`,
      tenant.id, shop.ownerEmail, hashPassword(DEMO_PASSWORD), shop.ownerName, t
    );
    run(
      `INSERT INTO users (tenant_id, email, password_hash, role, name, created_at) VALUES (?, ?, ?, 'staff', ?, ?)`,
      tenant.id, shop.staffEmail, hashPassword(DEMO_PASSWORD), shop.name_en + ' staff', t
    );
    for (const row of shop.board) {
      run(
        `INSERT INTO leaderboard (tenant_id, recipe_name, player_name, points, sold, recipe_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        tenant.id, row.recipe_name, row.player_name, row.points, row.sold, JSON.stringify(row.recipe), t
      );
    }
  }
}

export const DEMO = {
  password: DEMO_PASSWORD,
  adminPassword: ADMIN_PASSWORD,
  tenants: tenants.map((t) => ({ slug: t.slug, owner: t.ownerEmail, staff: t.staffEmail })),
};

const isMain = process.argv[1]?.includes('seed');
if (isMain) {
  openDb();
  seed(true);
  const n = all('SELECT slug FROM tenants');
  console.log('Seeded tenants:', n);
  closeDb();
}
