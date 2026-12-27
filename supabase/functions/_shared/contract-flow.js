// Steps of the subscription contracts, with their dependencies passed in so that Node's
// test runner covers the order of the calls and the retries (tests/contract.test.js).
//   stripe(method, path, params, idempotencyKey)
//   db.findOrder({ subscription, id }), db.insertOrder(row), db.updateOrder(id, patch), db.updateNotice(id, patch)
import { periodOf, refundOf, spreadRefund, withdrawUntil } from "./contract.js";

const iso = (ms) => (ms ? new Date(ms).toISOString() : null);
const sec = (s) => (s ? s * 1000 : null);
export const OVER = ["canceled", "incomplete_expired"];
const DEAD = ["failed", "canceled"];  // refunds that paid nothing

/** What a Stripe subscription says about its contract. */
export function orderPatch(sub) {
  const over = OVER.includes(sub.status), { end } = periodOf(sub);
  return {
    status: sub.status,
    period_end: iso(end),
    ends_at: iso(over ? sec(sub.ended_at || sub.canceled_at) : sec(sub.cancel_at) || (sub.cancel_at_period_end ? end : null)),
  };
}

/**
 * Brings the contract in line with Stripe; creates it for a subscription older than these
 * tables. `plan` is the plan bought. Returns the contract, or null if there is none yet.
 */
export async function syncOrder({ sub, plan, userId, db }) {
  let order = await db.findOrder({ subscription: sub.id, id: sub.metadata && sub.metadata.order_id });
  if (order && order.stripe_subscription_id && order.stripe_subscription_id !== sub.id) order = null;
  if (["incomplete", "incomplete_expired"].includes(sub.status) && !(order && order.concluded_at)) return order;  // never paid: no contract
  const patch = orderPatch(sub);
  const concluded = { stripe_subscription_id: sub.id, concluded_at: iso(sec(sub.created)), withdraw_until: withdrawUntil(sec(sub.created)) };
  if (order) return db.updateOrder(order.id, order.concluded_at ? patch : { ...patch, ...concluded });
  const price = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price;
  if (!plan || !price) return null;
  return db.insertOrder({
    ...patch, ...concluded, user_id: userId, plan, period: price.recurring && price.recurring.interval === "year" ? "year" : "month",
    amount: price.unit_amount || 0, currency: price.currency || "eur", start_now: null, requested_at: concluded.concluded_at,
  });
}

/** Card payments made for a subscription, latest first: [{ intent, amount }]. */
async function paymentsOf(stripe, subId) {
  const invoices = (await stripe("GET", "invoices?limit=100&status=paid&subscription=" + encodeURIComponent(subId))).data;
  const out = [];
  for (const inv of invoices) {
    if (!inv.amount_paid) continue;
    const list = (await stripe("GET", "invoice_payments?limit=100&status=paid&invoice=" + encodeURIComponent(inv.id))).data;
    for (const p of list) if (p.payment && p.payment.payment_intent) out.push({ intent: p.payment.payment_intent, amount: p.amount_paid });
  }
  return out;
}

/** Makes Stripe follow a declaration. Safe to run again: each step looks at the current state first. */
export async function settleNotice({ notice, order, stripe, db, now }) {
  const path = "subscriptions/" + order.stripe_subscription_id;
  let sub = await stripe("GET", path);
  const patch = { settled_at: iso(now || Date.now()), last_error: null };

  if (notice.kind === "cancellation") {
    if (!OVER.includes(sub.status) && !sub.cancel_at_period_end && !sub.cancel_at) sub = await stripe("POST", path, { cancel_at_period_end: "true" });
    const o = orderPatch(sub);
    await db.updateOrder(order.id, o);
    return db.updateNotice(notice.id, { ...patch, effective_at: o.ends_at });
  }

  // Withdrawal: the contract stops now, and the refund is worked out as of the declaration.
  if (!OVER.includes(sub.status)) sub = await stripe("DELETE", path);
  const payments = await paymentsOf(stripe, sub.id), { start, end } = periodOf(sub);
  const r = refundOf({ paid: payments.reduce((n, p) => n + p.amount, 0), startNow: order.start_now, start, end, at: Date.parse(notice.given_at) });
  await db.updateOrder(order.id, orderPatch(sub));
  return db.updateNotice(notice.id, { ...patch, effective_at: notice.given_at, refund_amount: r.refund, refund_status: r.refund > 0 ? "due" : "none" });
}

/**
 * Refunds a settled withdrawal to the card it was paid with. A refund already made for this
 * declaration (by its metadata, or by hand in Stripe since then) is recognised, so that a retry
 * never pays twice.
 */
export async function payRefund({ notice, order, stripe, db }) {
  if (notice.kind !== "withdrawal" || notice.refund_status !== "due") return notice;
  const { parts, missing } = spreadRefund(await paymentsOf(stripe, order.stripe_subscription_id), notice.refund_amount);
  if (missing > 0) throw new Error("payments do not cover the refund");
  const ids = [];
  for (const p of parts) {
    const past = (await stripe("GET", "refunds?limit=100&payment_intent=" + encodeURIComponent(p.intent))).data;
    const mine = past.find((r) => !DEAD.includes(r.status) && ((r.metadata && r.metadata.notice_id === notice.id)
      || (r.created * 1000 >= Date.parse(notice.given_at) && r.amount >= p.amount)));
    const r = mine || await stripe("POST", "refunds", { payment_intent: p.intent, amount: p.amount, reason: "requested_by_customer",
      metadata: { notice_id: notice.id } }, "refund-" + notice.id + "-" + p.intent + "-" + past.length);
    if (DEAD.includes(r.status)) throw new Error("refund " + r.status);
    ids.push(r.id);
  }
  return db.updateNotice(notice.id, { refund_status: "done", refund_ids: ids, last_error: null });
}
