// POST /functions/v1/stripe-webhook  (called by Stripe, deployed with --no-verify-jwt)
// The Stripe signature is the check. Keeps profiles.plan in line with the subscription:
// bought plan while active, back to an expired trial when it ends. Whatever the role: a
// climber who became a coach keeps an up-to-date subscription_status (plan_of() ignores
// the plan of staff, and it is right if they become a climber again).
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_STANDARD[_YEAR], STRIPE_PRICE_PREMIUM[_YEAR].
import { createClient } from "npm:@supabase/supabase-js@2";
import { stripe, subscriptionPatch, verifySignature } from "../_shared/stripe.js";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const env = (k: string) => Deno.env.get(k) || null;
const prices = { standard: [env("STRIPE_PRICE_STANDARD"), env("STRIPE_PRICE_STANDARD_YEAR")],
                 premium: [env("STRIPE_PRICE_PREMIUM"), env("STRIPE_PRICE_PREMIUM_YEAR")] };

async function apply(sub: any) {
  const secret = Deno.env.get("STRIPE_SECRET_KEY")!;
  let userId = sub.metadata?.user_id;
  if (!userId) {
    const { data } = await admin.from("profiles").select("id").eq("stripe_customer_id", sub.customer).maybeSingle();
    userId = data?.id;
  }
  if (!userId) return;
  // Always read the current state from Stripe (events can arrive out of order).
  const cur = await stripe(secret, "GET", "subscriptions/" + sub.id);
  await admin.from("profiles").update(subscriptionPatch(cur, prices)).eq("id", userId);
}

Deno.serve(async (req) => {
  const body = await req.text();
  const ok = await verifySignature(body, req.headers.get("stripe-signature"), Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "", 300);
  if (!ok) return new Response("bad signature", { status: 400 });
  const event = JSON.parse(body);
  const obj = event.data?.object ?? {};
  if (event.type === "checkout.session.completed" && obj.subscription) {
    await apply({ id: obj.subscription, customer: obj.customer, metadata: { user_id: obj.client_reference_id } });
  } else if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    await apply(obj);
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
