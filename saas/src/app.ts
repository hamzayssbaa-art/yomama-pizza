import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { COOKIE_NAME, PUBLIC_DIR, TENANT_BASE_DOMAIN } from './config.ts';
import {
  attachSession, requireAuth, requireRole, scopedTenantId, signSession,
} from './auth.ts';
import { hashPassword, verifyPassword } from './crypto.ts';
import {
  all, menuFor, nextOrderNumber, now, one, ordersThisMonth, run, staffCount,
  tenantByHost, tenantById, tenantBySlug,
  ORDER_FLOW, ORDER_STATUSES,
  type OrderRow, type OrderStatus, type TenantRow, type UserRow,
} from './db.ts';
import { MAMAS, cloneMenu } from './catalog.ts';
import { paymentProvider } from './payments.ts';
import { PLANS, planOf } from './plans.ts';
import { cleanText, isHex, isSlug, pricePizza, publicMenu, publicTenant, type PizzaInput } from './validate.ts';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function tenantFromPublic(req: express.Request) {
  const slug = cleanText(req.params.slug, 40);
  const tenant = tenantBySlug(slug);
  if (!tenant) throw httpError(404, 'Shop not found');
  return tenant;
}

function requireTenantScope(req: express.Request) {
  const requested = req.query.tenantId ? Number(req.query.tenantId) : req.body?.tenantId;
  const tenantId = scopedTenantId(req, requested ? Number(requested) : null);
  if (!tenantId) throw httpError(400, 'Tenant is required');
  const tenant = tenantById(tenantId);
  if (!tenant) throw httpError(404, 'Shop not found');
  if (req.session?.role !== 'superadmin' && req.session?.tenantId !== tenant.id) {
    throw httpError(404, 'Shop not found');
  }
  return tenant;
}

function orderDto(row: OrderRow) {
  return {
    id: row.id,
    number: row.number,
    guestName: row.guest_name,
    guestPhone: row.guest_phone,
    status: row.status,
    how: row.how,
    note: row.note,
    pizza: JSON.parse(row.pizza_json),
    price: row.price,
    paymentStatus: row.payment_status,
    paymentRef: row.payment_ref,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1.5mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, payments: paymentProvider().name });
  });

  app.get('/api/plans', (_req, res) => {
    res.json({ plans: Object.values(PLANS) });
  });

  app.get('/api/shops', (_req, res) => {
    const shops = all<TenantRow>('SELECT * FROM tenants WHERE status = ? ORDER BY id', 'active').map(publicTenant);
    res.json({ shops });
  });

  app.get('/api/resolve', (req, res) => {
    const host = String(req.headers.host || '');
    const byHost = tenantByHost(host);
    if (byHost) return res.json({ tenant: publicTenant(byHost), via: 'host' });
    const slug = cleanText(req.query.slug, 40);
    if (slug) {
      const t = tenantBySlug(slug);
      if (t) return res.json({ tenant: publicTenant(t), via: 'slug' });
    }
    res.status(404).json({ error: 'Shop not found' });
  });

  app.get('/api/public/:slug', (req, res, next) => {
    try {
      const tenant = tenantFromPublic(req);
      res.json({
        tenant: publicTenant(tenant),
        menu: publicMenu(menuFor(tenant.id)),
      });
    } catch (e) { next(e); }
  });

  app.get('/api/public/:slug/leaderboard', (req, res, next) => {
    try {
      const tenant = tenantFromPublic(req);
      const rows = all<{ recipe_name: string; player_name: string; points: number; sold: number; recipe_json: string }>(
        'SELECT recipe_name, player_name, points, sold, recipe_json FROM leaderboard WHERE tenant_id = ? ORDER BY points DESC, id ASC LIMIT 30',
        tenant.id
      ).map((r) => ({
        name: r.recipe_name,
        who: r.player_name,
        pts: r.points,
        sold: r.sold,
        recipe: JSON.parse(r.recipe_json),
      }));
      res.json({ sharePct: tenant.share_pct, entries: rows });
    } catch (e) { next(e); }
  });

  app.post('/api/public/:slug/orders', async (req, res, next) => {
    try {
      const tenant = tenantFromPublic(req);
      const plan = planOf(tenant.plan);
      if (plan.ordersPerMonth != null && ordersThisMonth(tenant.id) >= plan.ordersPerMonth) {
        throw httpError(402, 'This shop reached its monthly order limit');
      }
      const pizza = req.body?.pizza as PizzaInput;
      if (!pizza || typeof pizza !== 'object') throw httpError(400, 'Pizza is required');
      const price = pricePizza(tenant, pizza);
      const guestName = cleanText(req.body?.guestName, 40) || 'Guest';
      const guestPhone = cleanText(req.body?.guestPhone, 24) || null;
      const how = req.body?.how === 'pickup' ? 'pickup' : 'delivery';
      const note = cleanText(req.body?.note, 80) || null;
      const t = now();
      let customerId: number | null = null;
      if (guestPhone) {
        const existing = one<{ id: number }>(
          'SELECT id FROM customers WHERE tenant_id = ? AND phone = ?',
          tenant.id, guestPhone
        );
        if (existing) customerId = existing.id;
        else {
          const info = run(
            'INSERT INTO customers (tenant_id, name, phone, created_at) VALUES (?, ?, ?, ?)',
            tenant.id, guestName, guestPhone, t
          );
          customerId = Number(info.lastInsertRowid);
        }
      } else {
        const info = run(
          'INSERT INTO customers (tenant_id, name, phone, created_at) VALUES (?, ?, ?, ?)',
          tenant.id, guestName, null, t
        );
        customerId = Number(info.lastInsertRowid);
      }
      const number = nextOrderNumber(tenant.id);
      const pay = await paymentProvider().charge({
        amount: price,
        currency: tenant.currency,
        orderRef: `${tenant.slug}-${number}`,
        description: `${tenant.name_en} order ${number}`,
      });
      if (!pay.ok) throw httpError(402, 'Payment failed');
      const pic = typeof pizza.pic === 'string' && pizza.pic.startsWith('data:image/') ? pizza.pic.slice(0, 200000) : '';
      const stored = {
        dough: pizza.dough,
        size: pizza.size,
        sauce: pizza.sauce,
        tops: [...new Set(pizza.tops || [])],
        bake: pizza.bake,
        cuts: pizza.cuts,
        name: cleanText(pizza.name, 28),
        pic,
        gold: Number(pizza.gold) || 0,
        pts: Number(pizza.pts) || 0,
      };
      run(
        `INSERT INTO orders (
          tenant_id, number, customer_id, guest_name, guest_phone, status, how, note,
          pizza_json, price, payment_status, payment_ref, payment_provider, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        tenant.id, number, customerId, guestName, guestPhone, how, note,
        JSON.stringify(stored), price, pay.status, pay.ref, pay.provider, t, t
      );
      const order = one<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND number = ?', tenant.id, number)!;
      if (stored.name && stored.pts) {
        run(
          `INSERT INTO leaderboard (tenant_id, recipe_name, player_name, points, sold, recipe_json, created_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`,
          tenant.id, stored.name, guestName, stored.pts, JSON.stringify(stored), t
        );
      }
      res.status(201).json({ order: orderDto(order), payment: { provider: pay.provider, status: pay.status, mock: pay.provider === 'mock' } });
    } catch (e) { next(e); }
  });

  app.get('/api/public/:slug/orders/:number', (req, res, next) => {
    try {
      const tenant = tenantFromPublic(req);
      const number = Number(req.params.number);
      const order = one<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND number = ?', tenant.id, number);
      if (!order) throw httpError(404, 'Order not found');
      res.json({ order: orderDto(order) });
    } catch (e) { next(e); }
  });

  app.post('/api/auth/login', (req, res) => {
    const email = cleanText(req.body?.email, 80).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = one<UserRow>('SELECT * FROM users WHERE email = ?', email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    const token = signSession(user);
    res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000 });
    const tenant = user.tenant_id ? tenantById(user.tenant_id) : null;
    res.json({
      user: { id: user.id, email: user.email, role: user.role, name: user.name, tenantId: user.tenant_id },
      tenant: tenant ? publicTenant(tenant) : null,
      token,
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const tenant = req.session!.tenantId ? tenantById(req.session!.tenantId) : null;
    res.json({ user: req.session, tenant: tenant ? publicTenant(tenant) : null });
  });

  app.get('/api/admin/overview', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const orders = all<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 80', tenant.id);
      const sales = one<{ total: number; n: number }>(
        `SELECT COALESCE(SUM(price),0) AS total, COUNT(*) AS n FROM orders WHERE tenant_id = ? AND status != 'cancelled'`,
        tenant.id
      )!;
      const customers = one<{ n: number }>('SELECT COUNT(*) AS n FROM customers WHERE tenant_id = ?', tenant.id)!;
      res.json({
        tenant: publicTenant(tenant),
        plan: planOf(tenant.plan),
        usage: { ordersThisMonth: ordersThisMonth(tenant.id), staff: staffCount(tenant.id) },
        stats: { sales: sales.total, orders: sales.n, customers: customers.n },
        queue: orders.filter((o) => !['delivered', 'cancelled'].includes(o.status)).map(orderDto),
        recent: orders.slice(0, 20).map(orderDto),
      });
    } catch (e) { next(e); }
  });

  app.get('/api/admin/orders', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const status = cleanText(req.query.status, 20);
      const rows = status && ORDER_STATUSES.includes(status as OrderStatus)
        ? all<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND status = ? ORDER BY created_at DESC', tenant.id, status)
        : all<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 120', tenant.id);
      res.json({ orders: rows.map(orderDto) });
    } catch (e) { next(e); }
  });

  app.get('/api/admin/orders/:id', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const order = one<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND id = ?', tenant.id, Number(req.params.id));
      if (!order) throw httpError(404, 'Order not found');
      res.json({ order: orderDto(order) });
    } catch (e) { next(e); }
  });

  app.patch('/api/admin/orders/:id', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const order = one<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND id = ?', tenant.id, Number(req.params.id));
      if (!order) throw httpError(404, 'Order not found');
      const nextStatus = cleanText(req.body?.status, 20) as OrderStatus;
      if (!ORDER_STATUSES.includes(nextStatus)) throw httpError(400, 'Unknown status');
      if (order.status === 'delivered' || order.status === 'cancelled') {
        throw httpError(400, 'This order is already closed');
      }
      if (nextStatus !== 'cancelled') {
        const i = ORDER_FLOW.indexOf(order.status);
        const j = ORDER_FLOW.indexOf(nextStatus);
        if (j !== i + 1) throw httpError(400, 'Move the order one step at a time');
      }
      run('UPDATE orders SET status = ?, updated_at = ? WHERE tenant_id = ? AND id = ?', nextStatus, now(), tenant.id, order.id);
      if (nextStatus === 'delivered') {
        const pizza = JSON.parse(order.pizza_json);
        if (pizza?.name) {
          run(
            'UPDATE leaderboard SET sold = sold + 1 WHERE tenant_id = ? AND recipe_name = ?',
            tenant.id, pizza.name
          );
        }
      }
      const updated = one<OrderRow>('SELECT * FROM orders WHERE tenant_id = ? AND id = ?', tenant.id, order.id)!;
      res.json({ order: orderDto(updated) });
    } catch (e) { next(e); }
  });

  app.get('/api/admin/menu', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      res.json({ menu: publicMenu(menuFor(tenant.id)) });
    } catch (e) { next(e); }
  });

  app.patch('/api/admin/menu', requireAuth, requireRole('owner', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      for (const item of items) {
        const kind = cleanText(item.kind, 20);
        const key = cleanText(item.key, 40);
        const current = one('SELECT id FROM menu_items WHERE tenant_id = ? AND kind = ? AND key = ?', tenant.id, kind, key);
        if (!current) continue;
        const price = Number(item.price);
        const available = item.available === false || item.available === 0 ? 0 : 1;
        const nameEn = cleanText(item.nameEn, 40);
        const nameAr = cleanText(item.nameAr, 40);
        if (!Number.isFinite(price) || price < 0 || price > 999) throw httpError(400, 'Price is out of range');
        run(
          `UPDATE menu_items SET price = ?, available = ?, name_en = COALESCE(NULLIF(?, ''), name_en),
           name_ar = COALESCE(NULLIF(?, ''), name_ar) WHERE tenant_id = ? AND kind = ? AND key = ?`,
          price, available, nameEn, nameAr, tenant.id, kind, key
        );
      }
      res.json({ menu: publicMenu(menuFor(tenant.id)) });
    } catch (e) { next(e); }
  });

  app.patch('/api/admin/branding', requireAuth, requireRole('owner', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const nameEn = cleanText(req.body?.nameEn, 40) || tenant.name_en;
      const nameAr = cleanText(req.body?.nameAr, 40) || tenant.name_ar;
      const defaultLang = req.body?.defaultLang === 'ar' ? 'ar' : 'en';
      const colorMain = isHex(req.body?.colorMain) ? req.body.colorMain : tenant.color_main;
      const colorDeep = isHex(req.body?.colorDeep) ? req.body.colorDeep : tenant.color_deep;
      const colorPop = isHex(req.body?.colorPop) ? req.body.colorPop : tenant.color_pop;
      const fontDisplay = cleanText(req.body?.fontDisplay, 40) || tenant.font_display;
      const fontBody = cleanText(req.body?.fontBody, 40) || tenant.font_body;
      const mama = MAMAS.includes(req.body?.mama) ? req.body.mama : tenant.mama;
      const logoUrl = cleanText(req.body?.logoUrl, 200) || null;
      const currency = cleanText(req.body?.currency, 6).toUpperCase() || tenant.currency;
      let customDomain = tenant.custom_domain;
      if (req.body?.customDomain !== undefined) {
        const plan = planOf(tenant.plan);
        const domain = cleanText(req.body.customDomain, 80).toLowerCase() || null;
        if (domain && !plan.customDomain) throw httpError(402, 'Custom domains need the Pro plan');
        customDomain = domain;
      }
      run(
        `UPDATE tenants SET name_en=?, name_ar=?, default_lang=?, color_main=?, color_deep=?, color_pop=?,
         font_display=?, font_body=?, mama=?, logo_url=?, currency=?, custom_domain=? WHERE id=?`,
        nameEn, nameAr, defaultLang, colorMain, colorDeep, colorPop,
        fontDisplay, fontBody, mama, logoUrl, currency, customDomain, tenant.id
      );
      res.json({ tenant: publicTenant(tenantById(tenant.id)!) });
    } catch (e) { next(e); }
  });

  app.get('/api/admin/customers', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const customers = all(
        'SELECT id, name, phone, created_at FROM customers WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100',
        tenant.id
      );
      res.json({ customers });
    } catch (e) { next(e); }
  });

  app.get('/api/admin/leaderboard', requireAuth, requireRole('owner', 'staff', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const entries = all(
        'SELECT id, recipe_name, player_name, points, sold FROM leaderboard WHERE tenant_id = ? ORDER BY points DESC',
        tenant.id
      );
      res.json({ entries });
    } catch (e) { next(e); }
  });

  app.post('/api/admin/plan', requireAuth, requireRole('owner', 'superadmin'), (req, res, next) => {
    try {
      const tenant = requireTenantScope(req);
      const plan = req.body?.plan === 'pro' ? 'pro' : 'free';
      const info = PLANS[plan];
      run('UPDATE tenants SET plan = ? WHERE id = ?', plan, tenant.id);
      run(
        'INSERT INTO invoices (tenant_id, plan, amount, status, created_at) VALUES (?, ?, ?, ?, ?)',
        tenant.id, plan, info.monthly, 'mock-paid', now()
      );
      res.json({ tenant: publicTenant(tenantById(tenant.id)!), plan: info, billing: 'mock' });
    } catch (e) { next(e); }
  });

  app.get('/api/platform/tenants', requireAuth, requireRole('superadmin'), (_req, res) => {
    const tenants = all<TenantRow>('SELECT * FROM tenants ORDER BY id').map((t) => ({
      ...publicTenant(t),
      id: t.id,
      status: t.status,
      ordersThisMonth: ordersThisMonth(t.id),
    }));
    res.json({ tenants });
  });

  app.post('/api/platform/tenants', requireAuth, requireRole('superadmin'), (req, res, next) => {
    try {
      const slug = cleanText(req.body?.slug, 40).toLowerCase();
      if (!isSlug(slug)) throw httpError(400, 'Slug must be lowercase letters, numbers or dashes');
      if (tenantBySlug(slug) || one('SELECT id FROM tenants WHERE slug = ?', slug)) {
        throw httpError(409, 'That slug is taken');
      }
      const nameEn = cleanText(req.body?.nameEn, 40) || slug;
      const nameAr = cleanText(req.body?.nameAr, 40) || nameEn;
      const email = cleanText(req.body?.ownerEmail, 80).toLowerCase();
      const password = typeof req.body?.ownerPassword === 'string' ? req.body.ownerPassword : '';
      if (!email || password.length < 6) throw httpError(400, 'Owner email and a password of 6+ characters are required');
      const t = now();
      run(
        `INSERT INTO tenants (
          slug, name_en, name_ar, default_lang, color_main, color_deep, color_pop,
          font_display, font_body, mama, currency, plan, share_pct, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'free', 5, 'active', ?)`,
        slug, nameEn, nameAr, req.body?.defaultLang === 'ar' ? 'ar' : 'en',
        isHex(req.body?.colorMain) ? req.body.colorMain : '#e0261c',
        isHex(req.body?.colorDeep) ? req.body.colorDeep : '#a3130d',
        isHex(req.body?.colorPop) ? req.body.colorPop : '#ffc928',
        'Lilita One', 'Nunito', MAMAS.includes(req.body?.mama) ? req.body.mama : 'dee',
        cleanText(req.body?.currency, 6).toUpperCase() || 'USD', t
      );
      const tenant = one<TenantRow>('SELECT * FROM tenants WHERE slug = ?', slug)!;
      const stmt = getDbInsertMenu();
      for (const item of cloneMenu()) stmt(tenant.id, item);
      run(
        `INSERT INTO users (tenant_id, email, password_hash, role, name, created_at) VALUES (?, ?, ?, 'owner', ?, ?)`,
        tenant.id, email, hashPassword(password), nameEn, t
      );
      res.status(201).json({ tenant: publicTenant(tenant) });
    } catch (e) { next(e); }
  });

  app.use(express.static(PUBLIC_DIR, { index: false }));

  app.get('/', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
  app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
  app.get('/platform', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'platform.html')));
  app.get('/s/:slug', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'store.html')));
  app.get('/s/:slug/*', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'store.html')));

  app.use((req, res, next) => {
    const host = String(req.headers.host || '');
    const sub = host.split(':')[0];
    if (sub.endsWith('.' + TENANT_BASE_DOMAIN) || tenantByHost(host)) {
      if (!req.path.startsWith('/api') && !req.path.startsWith('/admin') && !req.path.startsWith('/platform')) {
        return res.sendFile(path.join(PUBLIC_DIR, 'store.html'));
      }
    }
    next();
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || 'Server error' });
  });

  return app;
}

function getDbInsertMenu() {
  return (tenantId: number, item: ReturnType<typeof cloneMenu>[number]) => {
    run(
      `INSERT INTO menu_items (tenant_id, kind, key, name_en, name_ar, price, available, allergens, extra, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      tenantId, item.kind, item.key, item.name_en, item.name_ar, item.price,
      item.available === false ? 0 : 1, JSON.stringify(item.allergens || []),
      JSON.stringify(item.extra || {}), item.sort
    );
  };
}
