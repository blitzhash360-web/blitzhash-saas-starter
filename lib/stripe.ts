import Stripe from 'stripe';
import { requireEnv } from '@/lib/env.js';

let client: Stripe | null = null;
export function getStripe() {
  client ??= new Stripe(requireEnv('STRIPE_SECRET_KEY'));
  return client;
}
