import type { MenuKind } from './db.ts';

export type CatalogItem = {
  kind: MenuKind;
  key: string;
  name_en: string;
  name_ar: string;
  price: number;
  available?: boolean;
  allergens?: string[];
  extra?: Record<string, unknown>;
  sort: number;
};

export const MAMAS = ['dee', 'rosa', 'lupe', 'zohra', 'yuki'] as const;

export const DEFAULT_MENU: CatalogItem[] = [
  { kind: 'dough', key: 'classic', name_en: 'Classic', name_ar: 'كلاسيكية', price: 0, allergens: ['wheat'], sort: 1 },
  { kind: 'dough', key: 'thin', name_en: 'Thin', name_ar: 'رقيقة', price: 0, allergens: ['wheat'], sort: 2 },
  { kind: 'dough', key: 'wheat', name_en: 'Whole wheat', name_ar: 'قمح كامل', price: 1, allergens: ['wheat'], sort: 3 },
  { kind: 'size', key: 's', name_en: '10 inch', name_ar: '10 إنش', price: 9, extra: { inches: 9, radius: 112 }, sort: 1 },
  { kind: 'size', key: 'm', name_en: '12 inch', name_ar: '12 إنش', price: 12, extra: { inches: 12, radius: 132 }, sort: 2 },
  { kind: 'size', key: 'l', name_en: '14 inch', name_ar: '14 إنش', price: 15, extra: { inches: 14, radius: 152 }, sort: 3 },
  { kind: 'size', key: 'x', name_en: '16 inch', name_ar: '16 إنش', price: 18, extra: { inches: 16, radius: 170 }, sort: 4 },
  { kind: 'sauce', key: 'red', name_en: 'Tomato', name_ar: 'طماطم', price: 0, extra: { color: '#c8281a' }, sort: 1 },
  { kind: 'sauce', key: 'white', name_en: 'White', name_ar: 'بيضاء', price: 0, allergens: ['milk'], extra: { color: '#f5ead2' }, sort: 2 },
  { kind: 'sauce', key: 'pesto', name_en: 'Pesto', name_ar: 'بيستو', price: 0, allergens: ['tree nuts', 'milk'], extra: { color: '#5f8a2c' }, sort: 3 },
  { kind: 'sauce', key: 'bbq', name_en: 'BBQ', name_ar: 'باربكيو', price: 0, extra: { color: '#7a2c14' }, sort: 4 },
  { kind: 'topping', key: 'cheese', name_en: 'Mozzarella', name_ar: 'موزاريلا', price: 0, allergens: ['milk'], sort: 1 },
  { kind: 'topping', key: 'pepperoni', name_en: 'Beef pepperoni', name_ar: 'بيبروني لحم بقري', price: 2, sort: 2 },
  { kind: 'topping', key: 'mushroom', name_en: 'Mushroom', name_ar: 'فطر', price: 1.5, sort: 3 },
  { kind: 'topping', key: 'olive', name_en: 'Olives', name_ar: 'زيتون', price: 1.5, sort: 4 },
  { kind: 'topping', key: 'pepper', name_en: 'Peppers', name_ar: 'فلفل', price: 1.5, sort: 5 },
  { kind: 'topping', key: 'onion', name_en: 'Red onion', name_ar: 'بصل أحمر', price: 1, sort: 6 },
  { kind: 'topping', key: 'chicken', name_en: 'Chicken', name_ar: 'دجاج', price: 2.5, sort: 7 },
  { kind: 'topping', key: 'basil', name_en: 'Fresh basil', name_ar: 'ريحان طازج', price: 1, sort: 8 },
  { kind: 'topping', key: 'pineapple', name_en: 'Pineapple', name_ar: 'أناناس', price: 1.5, sort: 9 },
  { kind: 'bake', key: 'light', name_en: 'Light', name_ar: 'خفيف', price: 0, extra: { bake: 0.34 }, sort: 1 },
  { kind: 'bake', key: 'golden', name_en: 'Golden', name_ar: 'ذهبي', price: 0, extra: { bake: 0.54 }, sort: 2 },
  { kind: 'bake', key: 'well', name_en: 'Well done', name_ar: 'ناضج جيدًا', price: 0, extra: { bake: 0.74 }, sort: 3 },
];

export function cloneMenu(overrides: Partial<Record<string, Partial<CatalogItem>>> = {}): CatalogItem[] {
  return DEFAULT_MENU.map((item) => {
    const key = `${item.kind}:${item.key}`;
    return { ...item, ...(overrides[key] || {}) };
  });
}
