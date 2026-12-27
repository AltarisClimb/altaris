// Called every hour by pg_cron (README §5) with the header  x-cron-secret: <CRON_SECRET>.
// Deploy with --no-verify-jwt: the shared secret is the check.
//   1. finishes what a withdrawal or cancellation left undone (Stripe or e-mail unavailable)
//   2. sends the order confirmations that did not leave
//   3. sends the reminder before a yearly renewal (L. 215-1)
import { reminderState } from "../_shared/contract.js";
import { orderPatch, OVER } from "../_shared/contract-flow.js";
import { admin, db, processNotice, sendConfirmation, sendReminder, stripe } from "../_shared/contract-server.ts";
import { priceOf } from "../_shared/stripe.js";

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });
  const now = Date.now(), done = { notices: 0, confirmations: 0, reminders: 0, late: 0, errors: 0 };
  const attempt = async (what: string, id: string, run: () => Promise<void>) => {
    try { await run(); } catch (e) { done.errors++; console.error(what, id, (e as Error)?.message ?? e); }
  };

  const { data: notices } = await admin.from("subscription_notices").select("id")
    .or("settled_at.is.null,ack_sent_at.is.null,refund_status.eq.due").order("given_at").limit(100);
  for (const n of notices ?? []) await attempt("notice", n.id, async () => { await processNotice(n.id); done.notices++; });

  const { data: fresh } = await admin.from("subscription_orders").select("*")
    .not("concluded_at", "is", null).not("start_now", "is", null).is("confirmation_sent_at", null).limit(100);
  for (const o of fresh ?? []) await attempt("confirmation", o.id, async () => { await sendConfirmation(o); done.confirmations++; });

  // Wider than the three-month window; reminderState() has the exact dates.
  const { data: yearly } = await admin.from("subscription_orders").select("*").eq("period", "year").is("ends_at", null)
    .in("status", ["active", "trialing", "past_due"]).lt("period_end", new Date(now + 95 * 86400000).toISOString()).limit(500);
  for (const o of yearly ?? []) await attempt("reminder", o.id, async () => {
    if (reminderState(Date.parse(o.period_end), now).state === "early") return;
    // Stripe has the last word on the date, the price and whether it still renews.
    const sub = await stripe("GET", "subscriptions/" + o.stripe_subscription_id);
    const order = await db.updateOrder(o.id, orderPatch(sub)), price = priceOf(sub);
    if (OVER.includes(sub.status) || order.ends_at || price?.recurring?.interval !== "year") return;
    const r = reminderState(Date.parse(order.period_end), now);
    if (r.state === "early" || order.reminder_for === r.deadline) return;
    if (r.state === "late") { done.late++; return console.error("reminder missed", o.id, r.deadline); }
    if (await sendReminder(order, r.deadline, { amount: price.unit_amount, currency: price.currency })) done.reminders++;
  });
  return new Response(JSON.stringify(done), { headers: { "Content-Type": "application/json" } });
});
