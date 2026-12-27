// POST /functions/v1/checkout
//   { plan: "standard" | "premium", period: "month" | "year", preview: true }
//     → { amount, currency, startsAt }  what the summary screen shows before ordering
//   { plan, period, startNow, amount, termsVersion }
//     → { url }  records the order, then opens Stripe Checkout
// startNow: the person ticked the express request to start before the 14 days end. Without it,
// the subscription (and the first payment) starts once the withdrawal period is over.
// The plan itself is only changed by stripe-webhook once Stripe confirms.
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_STANDARD, STRIPE_PRICE_PREMIUM (monthly),
// STRIPE_PRICE_STANDARD_YEAR, STRIPE_PRICE_PREMIUM_YEAR (yearly, optional), SITE_URL.
import { createClient } from "npm:@supabase/supabase-js@2";
import { deferredStart } from "../_shared/contract.js";
import { OVER } from "../_shared/contract-flow.js";
import { admin, db, SITE, stripe } from "../_shared/contract-server.ts";
import { cors } from "../_shared/cors.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const PAGE_OPEN = 3600_000;                                // the payment page stays open for one hour

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!Deno.env.get("STRIPE_SECRET_KEY")) return json({ error: "not configured" }, 503);

  const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "auth" }, 401);

  const { plan, period: per, preview, startNow, amount, termsVersion } = await req.json().catch(() => ({}));
  if (plan !== "standard" && plan !== "premium") return json({ error: "plan" }, 400);
  const period = per === "year" ? "year" : "month";
  const price = Deno.env.get("STRIPE_PRICE_" + plan.toUpperCase() + (period === "year" ? "_YEAR" : ""));
  if (!price) return json({ error: "plan" }, 400);

  const { data: prof } = await admin.from("profiles").select("email, full_name, role, stripe_customer_id").eq("id", user.id).single();
  if (!prof || prof.role !== "student") return json({ error: "forbidden" }, 403);

  try {
    // The amount shown and agreed to is Stripe's, not a copy that could be out of date.
    const p = await stripe("GET", "prices/" + price);
    const startsAt = deferredStart(Date.now(), PAGE_OPEN);
    if (preview) return json({ amount: p.unit_amount, currency: p.currency, startsAt: new Date(startsAt).toISOString() });
    if (typeof startNow !== "boolean" || !/^[0-9A-Za-z._-]{1,32}$/.test(termsVersion ?? "")) return json({ error: "order" }, 400);
    if (amount !== p.unit_amount) return json({ error: "price_changed" }, 409);

    let customer = prof.stripe_customer_id;
    if (!customer) {
      const c = await stripe("POST", "customers", { email: prof.email, name: prof.full_name || undefined, metadata: { user_id: user.id } });
      customer = c.id;
      await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
    } else {
      // Never two subscriptions: neither one already running, nor one left open in another tab.
      const q = "customer=" + encodeURIComponent(customer) + "&limit=100";
      const subs = (await stripe("GET", "subscriptions?status=all&" + q)).data;
      if (subs.some((s: any) => !OVER.includes(s.status) && s.status !== "incomplete")) return json({ error: "already" }, 409);
      for (const s of (await stripe("GET", "checkout/sessions?status=open&" + q)).data) await stripe("POST", "checkout/sessions/" + s.id + "/expire");
    }

    // The express request (or its absence) is dated here, by the database.
    const order = await db.insertOrder({ user_id: user.id, plan, period, amount: p.unit_amount, currency: p.currency, terms_version: termsVersion, start_now: startNow });
    const { data: me } = await admin.from("profiles").select("lang").eq("id", user.id).single();
    const session = await stripe("POST", "checkout/sessions", {
      mode: "subscription", customer, client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      metadata: { order_id: order.id },
      subscription_data: { metadata: { user_id: user.id, order_id: order.id, start_now: startNow ? "1" : "0" },
        ...(startNow ? {} : { trial_end: Math.floor(startsAt / 1000) }) },
      custom_text: { submit: { message: me?.lang === "en"
        ? "By confirming, you place an order with an obligation to pay."
        : "En validant, vous passez une commande avec obligation de paiement." } },
      payment_method_collection: "always",
      expires_at: Math.floor((Date.now() + PAGE_OPEN) / 1000),
      allow_promotion_codes: "true", locale: "auto",
      success_url: SITE + "/?tab=profile&billing=" + (startNow ? "ok" : "later"), cancel_url: SITE + "/?tab=profile",
    });
    return json({ url: session.url });
  } catch (e) {
    console.error("checkout", (e as Error)?.message ?? e);
    return json({ error: "failed" }, 502);
  }
});
