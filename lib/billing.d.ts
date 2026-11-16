import type Stripe from 'stripe';
export declare const HANDLED_EVENTS: Set<string>;
export declare function verifyStripeEvent(stripe: Stripe, rawBody: string, signature: string | null, secret: string): Stripe.Event;
export declare function toSubscriptionRow(sub: any, userId: string): Record<string, unknown>;
export declare function handleStripeEvent(event: { id: string; type: string; data: { object: any } }, db: any): Promise<{ status: 'processed' | 'duplicate' | 'ignored'; detail?: string }>;
export declare function hasActivePlan(subscriptions?: { status: string }[] | null): boolean;
export declare function supabaseBillingDb(admin: any): any;
