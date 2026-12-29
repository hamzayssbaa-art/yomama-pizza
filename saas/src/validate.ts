import { menuFor, type MenuRow, type TenantRow } from './db.ts';

const KEY = /^[a-z0-9-]{2,40}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export function cleanText(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  return [...value.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()].slice(0, max).join('');
}

export function isSlug(value: string) {
  return KEY.test(value);
}

export function isHex(value: string) {
  return HEX.test(value);
}

export type PizzaInput = {
  dough: string;
  size: string;
  sauce: string;
  tops: string[];
  bake: string;
  cuts: number;
  name?: string;
  pic?: string;
  gold?: number;
  pts?: number;
};

export function pricePizza(tenant: TenantRow, pizza: PizzaInput) {
  const items = menuFor(tenant.id);
  const find = (kind: string, key: string) => items.find((i) => i.kind === kind && i.key === key);
  const dough = find('dough', pizza.dough);
  const size = find('size', pizza.size);
  const sauce = find('sauce', pizza.sauce);
  const bake = find('bake', pizza.bake);
  if (!dough?.available || !size?.available || !sauce?.available || !bake?.available) {
    throw Object.assign(new Error('That choice is not on this shop menu'), { status: 400 });
  }
  if (![3, 4, 5].includes(pizza.cuts)) {
    throw Object.assign(new Error('Cuts must be 3, 4 or 5'), { status: 400 });
  }
  const tops = [...new Set(pizza.tops)];
  let total = size.price + dough.price + sauce.price;
  for (const key of tops) {
    const topping = find('topping', key);
    if (!topping?.available) {
      throw Object.assign(new Error(`Topping ${key} is not available`), { status: 400 });
    }
    total += topping.price;
  }
  return Math.round(total * 100) / 100;
}

export function publicMenu(items: MenuRow[]) {
  return items.map((i) => ({
    kind: i.kind,
    key: i.key,
    nameEn: i.name_en,
    nameAr: i.name_ar,
    price: i.price,
    available: !!i.available,
    allergens: JSON.parse(i.allergens || '[]'),
    extra: JSON.parse(i.extra || '{}'),
    sort: i.sort,
  }));
}

export function publicTenant(t: TenantRow) {
  return {
    slug: t.slug,
    nameEn: t.name_en,
    nameAr: t.name_ar,
    defaultLang: t.default_lang,
    colors: { main: t.color_main, deep: t.color_deep, pop: t.color_pop },
    fonts: { display: t.font_display, body: t.font_body },
    logoUrl: t.logo_url,
    mama: t.mama,
    currency: t.currency,
    plan: t.plan,
    sharePct: t.share_pct,
    customDomain: t.custom_domain,
  };
}
