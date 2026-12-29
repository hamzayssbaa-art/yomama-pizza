import test from 'node:test';
import assert from 'node:assert/strict';
import { auth, login, samplePizza, withServer } from './helpers.ts';

test('tenant A cannot read tenant B orders, menu writes, or customers', async () => {
  await withServer(async (base) => {
    const a = await login(base, 'owner@yomama.demo', 'pizza123');
    const b = await login(base, 'owner@zitoun.demo', 'pizza123');

    const placed = await fetch(base + '/api/public/yo-mama/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestName: 'Amina', guestPhone: '0600000001', pizza: samplePizza }),
    });
    assert.equal(placed.status, 201);
    const order = (await placed.json() as { order: { id: number; number: number } }).order;

    const own = await fetch(base + '/api/admin/orders/' + order.id, { headers: auth(a.token) });
    assert.equal(own.status, 200);

    const stolen = await fetch(base + '/api/admin/orders/' + order.id, { headers: auth(b.token) });
    assert.equal(stolen.status, 404);

    const queueB = await fetch(base + '/api/admin/orders', { headers: auth(b.token) });
    const bodyB = await queueB.json() as { orders: { id: number }[] };
    assert.equal(bodyB.orders.some((o) => o.id === order.id), false);

    const sneak = await fetch(base + '/api/admin/orders/' + order.id + '?tenantId=' + a.user.tenantId, { headers: auth(b.token) });
    assert.equal(sneak.status, 404);

    const before = await fetch(base + '/api/public/yo-mama').then((r) => r.json()) as { menu: { kind: string; key: string; price: number }[] };
    const oliveBefore = before.menu.find((i) => i.kind === 'topping' && i.key === 'olive')!.price;
    const menuHack = await fetch(base + '/api/admin/menu?tenantId=' + a.user.tenantId, {
      method: 'PATCH',
      headers: auth(b.token),
      body: JSON.stringify({ items: [{ kind: 'topping', key: 'olive', price: 1, available: true }] }),
    });
    assert.ok(menuHack.status === 200 || menuHack.status === 404);
    const after = await fetch(base + '/api/public/yo-mama').then((r) => r.json()) as { menu: { kind: string; key: string; price: number }[] };
    const oliveAfter = after.menu.find((i) => i.kind === 'topping' && i.key === 'olive')!.price;
    assert.equal(oliveAfter, oliveBefore);

    const customersB = await fetch(base + '/api/admin/customers', { headers: auth(b.token) });
    const cust = await customersB.json() as { customers: { phone: string | null }[] };
    assert.equal(cust.customers.some((c) => c.phone === '0600000001'), false);

    const publicB = await fetch(base + '/api/public/dar-zitoun/orders/' + order.number);
    const publicYo = await fetch(base + '/api/public/yo-mama/orders/' + order.number);
    assert.equal(publicYo.status, 200);
    // Same order number may exist independently, but B must not return A's pizza name from A's row.
    if (publicB.status === 200) {
      const other = await publicB.json() as { order: { pizza: { name: string }; guestName: string } };
      assert.notEqual(other.order.guestName, 'Amina');
    } else {
      assert.equal(publicB.status, 404);
    }
  });
});

test('staff cannot edit another tenant and unauthenticated admin is blocked', async () => {
  await withServer(async (base) => {
    const staff = await login(base, 'staff@zitoun.demo', 'pizza123');
    const denied = await fetch(base + '/api/admin/branding', {
      method: 'PATCH',
      headers: auth(staff.token),
      body: JSON.stringify({ nameEn: 'Hacked' }),
    });
    assert.equal(denied.status, 403);

    const anon = await fetch(base + '/api/admin/overview');
    assert.equal(anon.status, 401);
  });
});
