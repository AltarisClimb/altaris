// POST /functions/v1/contract
//   { notice: "<uuid>" } → { notice }  makes Stripe follow a declaration recorded by give_notice(),
//                                      refunds a withdrawal and sends the acknowledgement
//   {}                   → { orders }  creates the missing contract of someone who subscribed
//                                      before these tables existed, so that they can cancel here
// Works for any signed-in person whose contract it is, whatever their role: a climber who
// became a coach must still be able to cancel.
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_*, BREVO_API_KEY, MAIL_FROM, SITE_URL.
import { createClient } from "npm:@supabase/supabase-js@2";
import { OVER } from "../_shared/contract-flow.js";
import { admin, processNotice, stripe, syncSubscription } from "../_shared/contract-server.ts";
import { cors } from "../_shared/cors.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!Deno.env.get("STRIPE_SECRET_KEY")) return json({ error: "not configured" }, 503);
  // As the caller: the row level security decides which declarations they can see.
  const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "auth" }, 401);
  const { notice } = await req.json().catch(() => ({}));

  try {
    if (notice) {
      const { data } = await caller.from("subscription_notices").select("id").eq("id", notice).eq("user_id", user.id).maybeSingle();
      if (!data) return json({ error: "forbidden" }, 403);
      return json({ notice: await processNotice(data.id) });
    }
    const { data: prof } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
    const orders = [];
    if (prof?.stripe_customer_id) {
      const subs = (await stripe("GET", "subscriptions?limit=100&customer=" + encodeURIComponent(prof.stripe_customer_id))).data;
      for (const s of subs) if (!OVER.includes(s.status)) orders.push(await syncSubscription(s, user.id));
    }
    return json({ orders: orders.filter(Boolean).length });
  } catch (e) {
    console.error("contract", (e as Error)?.message ?? e);
    return json({ error: "failed" }, 502);
  }
});
