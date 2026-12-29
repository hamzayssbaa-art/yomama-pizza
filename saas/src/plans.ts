import type { PlanId } from './db.ts';

export type Plan = {
  id: PlanId;
  nameEn: string;
  nameAr: string;
  monthly: number;
  ordersPerMonth: number | null;
  staff: number;
  customDomain: boolean;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    nameEn: 'Free',
    nameAr: 'مجاني',
    monthly: 0,
    ordersPerMonth: 40,
    staff: 2,
    customDomain: false,
  },
  pro: {
    id: 'pro',
    nameEn: 'Pro',
    nameAr: 'احترافي',
    monthly: 29,
    ordersPerMonth: null,
    staff: 20,
    customDomain: true,
  },
};

export function planOf(id: string): Plan {
  return id === 'pro' ? PLANS.pro : PLANS.free;
}
