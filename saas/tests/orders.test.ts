import test from 'node:test';
import assert from 'node:assert/strict';
import { auth, login, samplePizza, withServer } from './helpers.ts';

test('guest order lands in that shop queue and walks the status flow', async () => {
  await withServer(async (base) => {
    const owner = await login(base, 'owner@yomama.demo', 'pizza123');
    const placed = await fetch(base + '/api/public/yo-mama/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Samir',
        guestPhone: '0611111111',
        how: 'pickup',
        note: 'No nuts',
        pizza: samplePizza,
      }),
    });
    assert.equal(placed.status, 201);
    const created = await placed.json() as { order: { id: number; status: string; price: number; paymentStatus: string }; payment: { mock: boolean } };
    assert.equal(created.order.status, 'new');
    assert.equal(created.payment.mock, true);
    assert.ok(created.order.price > 0);
    assert.equal(created.order.paymentStatus, 'paid');

    const overview = await fetch(base + '/api/admin/overview', { headers: auth(owner.token) });
    const dash = await overview.json() as { queue: { id: number; guestName: string }[] };
    assert.equal(dash.queue.some((o) => o.id === created.order.id && o.guestName === 'Samir'), true);

    const steps = ['preparing', 'baking', 'ready', 'delivered'] as const;
    for (const status of steps) {
      const res = await fetch(base + '/api/admin/orders/' + created.order.id, {
        method: 'PATCH',
        headers: auth(owner.token),
        body: JSON.stringify({ status }),
      });
      assert.equal(res.status, 200);
      const body = await res.json() as { order: { status: string } };
      assert.equal(body.order.status, status);
    }

    const skip = await fetch(base + '/api/public/yo-mama/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestName: 'Lina', pizza: samplePizza }),
    });
    const second = await skip.json() as { order: { id: number } };
    const bad = await fetch(base + '/api/admin/orders/' + second.order.id, {
      method: 'PATCH',
      headers: auth(owner.token),
      body: JSON.stringify({ status: 'ready' }),
    });
    assert.equal(bad.status, 400);

    const cancel = await fetch(base + '/api/admin/orders/' + second.order.id, {
      method: 'PATCH',
      headers: auth(owner.token),
      body: JSON.stringify({ status: 'cancelled' }),
    });
    assert.equal(cancel.status, 200);
  });
});

test('unavailable topping is rejected and shops keep different menus', async () => {
  await withServer(async (base) => {
    const yo = await fetch(base + '/api/public/yo-mama').then((r) => r.json()) as { tenant: { nameEn: string; colors: { main: string } }; menu: { key: string; available: boolean; price: number; kind: string }[] };
    const dz = await fetch(base + '/api/public/dar-zitoun').then((r) => r.json()) as { tenant: { nameEn: string; colors: { main: string }; defaultLang: string }; menu: { key: string; available: boolean; price: number; kind: string }[] };
    assert.notEqual(yo.tenant.colors.main, dz.tenant.colors.main);
    assert.equal(dz.tenant.defaultLang, 'ar');
    const pineYo = yo.menu.find((i) => i.kind === 'topping' && i.key === 'pineapple');
    const pineDz = dz.menu.find((i) => i.kind === 'topping' && i.key === 'pineapple');
    assert.equal(pineYo?.available, true);
    assert.equal(pineDz?.available, false);

    const bad = await fetch(base + '/api/public/dar-zitoun/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestName: 'Omar', pizza: { ...samplePizza, tops: ['cheese', 'pineapple'] } }),
    });
    assert.equal(bad.status, 400);
  });
});
