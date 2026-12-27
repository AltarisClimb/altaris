// POST /functions/v1/stripe-webhook  (called by Stripe, deployed with --no-verify-jwt)
// The Stripe signature is the check. Keeps profiles.plan in line with the subscription
// (bought plan while active, back to an expired trial when it ends; whatever the role: a
// climber who became a coach may still have a subscription running) and the contract
// (subscription_orders), then sends the order confirmation.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_STANDARD[_YEAR], STRIPE_PRICE_PREMIUM[_YEAR],
// BREVO_API_KEY, MAIL_FROM, SITE_URL, SELLER_IDENTITY.
import { admin, prices, sendConfirmation, stripe, syncSubscription } from "../_shared/contract-server.ts";
import { planFromSubscription, subscriptionPatch, verifySignature } from "../_shared/stripe.js";

async function apply(sub: any) {
  let userId = sub.metadata?.user_id;
  if (!userId) {
    const { data } = await admin.from("profiles").select("id").eq("stripe_customer_id", sub.customer).maybeSingle();
    userId = data?.id;
  }
  if (!userId) return;
  // Always read the current state from Stripe (events can arrive out of order).
  const cur = await stripe("GET", "subscriptions/" + sub.id);
  const r = planFromSubscription(cur, prices);
  // A late event about an old subscription must not close the one that replaced it.
  const { data: other } = r.ended ? await admin.from("subscription_orders").select("id").eq("user_id", userId)
    .neq("stripe_subscription_id", cur.id).in("status", ["active", "trialing", "past_due"]).limit(1) : { data: null };
  if (!other?.length) {
    const { error } = await admin.from("profiles").update(subscriptionPatch(cur, prices)).eq("id", userId);
    if (error) throw error;
  }
  // Deleting an account cancels its subscription, and this event may arrive once the
  // account is gone: the contract is then kept without a link to it.
  const { data: person, error: failed } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (failed) throw failed;
  const order = await syncSubscription(cur, person ? userId : null);
  if (order && order.start_now !== null) await sendConfirmation(order);
}

Deno.serve(async (req) => {
  const body = await req.text();
  const ok = await verifySignature(body, req.headers.get("stripe-signature"), Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "", 300);
  if (!ok) return new Response("bad signature", { status: 400 });
  const event = JSON.parse(body);
  const obj = event.data?.object ?? {};
  try {
    if (event.type === "checkout.session.completed" && obj.subscription) {
      await apply({ id: obj.subscription, customer: obj.customer, metadata: { user_id: obj.client_reference_id } });
    } else if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
      await apply(obj);
    }
  } catch (e) {
    // Not a 2xx: Stripe sends the event again later.
    console.error("webhook", event.type, (e as Error)?.message ?? e);
    return new Response("retry", { status: 500 });
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
