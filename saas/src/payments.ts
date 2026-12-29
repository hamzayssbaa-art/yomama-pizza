import { PAYMENTS, STRIPE_SECRET_KEY } from './config.ts';

export type ChargeInput = {
  amount: number;
  currency: string;
  orderRef: string;
  description: string;
};

export type ChargeResult = {
  ok: boolean;
  ref: string;
  status: 'paid' | 'failed';
  provider: string;
};

export interface PaymentProvider {
  name: string;
  charge(input: ChargeInput): Promise<ChargeResult>;
}

export class MockPaymentProvider implements PaymentProvider {
  name = 'mock';
  async charge(input: ChargeInput): Promise<ChargeResult> {
    return {
      ok: true,
      ref: `mock_${input.orderRef}_${Date.now()}`,
      status: 'paid',
      provider: this.name,
    };
  }
}

/** Stripe test-mode adapter. Refuses live keys and never charges real cards. */
export class StripeTestPaymentProvider implements PaymentProvider {
  name = 'stripe-test';
  constructor(private secret: string) {
    if (!secret.startsWith('sk_test_')) {
      throw new Error('Stripe adapter only accepts test keys that start with sk_test_');
    }
  }
  async charge(input: ChargeInput): Promise<ChargeResult> {
    const body = new URLSearchParams({
      amount: String(Math.round(input.amount * 100)),
      currency: input.currency.toLowerCase(),
      'payment_method_types[]': 'card',
      confirm: 'true',
      payment_method: 'pm_card_visa',
      description: input.description,
    });
    const res = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const data = await res.json() as { id?: string; status?: string; error?: { message?: string } };
    if (!res.ok || data.status !== 'succeeded') {
      return { ok: false, ref: data.id || 'stripe_failed', status: 'failed', provider: this.name };
    }
    return { ok: true, ref: data.id || 'stripe_ok', status: 'paid', provider: this.name };
  }
}

export function paymentProvider(): PaymentProvider {
  if (PAYMENTS === 'stripe' && STRIPE_SECRET_KEY) {
    return new StripeTestPaymentProvider(STRIPE_SECRET_KEY);
  }
  return new MockPaymentProvider();
}
