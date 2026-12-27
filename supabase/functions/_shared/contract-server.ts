// Database, Stripe and e-mail access for the subscription contracts, shared by
// checkout, contract, contract-jobs and stripe-webhook. The steps are in contract-flow.js.
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_*, BREVO_API_KEY, MAIL_FROM, SITE_URL,
// SELLER_IDENTITY (name, address and e-mail shown in the withdrawal form), REFUND_MODE.
import { createClient } from "npm:@supabase/supabase-js@2";
import { payRefund, settleNotice, syncOrder } from "./contract-flow.js";
import { contractMail } from "./contract-mail.js";
import { planOfPrice, priceOf, stripe as call } from "./stripe.js";

export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const env = (k: string) => Deno.env.get(k) || null;
export const SITE = env("SITE_URL") ?? "";
export const prices = { standard: [env("STRIPE_PRICE_STANDARD"), env("STRIPE_PRICE_STANDARD_YEAR")],
                        premium: [env("STRIPE_PRICE_PREMIUM"), env("STRIPE_PRICE_PREMIUM_YEAR")] };

export const stripe = (method: string, path: string, params?: unknown, key?: string) =>
  call(Deno.env.get("STRIPE_SECRET_KEY")!, method, path, params, key);

const one = async (q: any) => { const { data, error } = await q; if (error) throw error; return data; };
export const db = {
  findOrder: async ({ subscription, id }: { subscription: string; id?: string }) =>
    await one(admin.from("subscription_orders").select("*").eq("stripe_subscription_id", subscription).maybeSingle())
    ?? (id ? await one(admin.from("subscription_orders").select("*").eq("id", id).maybeSingle()) : null),
  insertOrder: (row: any) => one(admin.from("subscription_orders").insert(row).select("*").single()),
  updateOrder: (id: string, patch: any) => one(admin.from("subscription_orders").update(patch).eq("id", id).select("*").single()),
  updateNotice: (id: string, patch: any) => one(admin.from("subscription_notices").update(patch).eq("id", id).select("*").single()),
};
export const orderById = (id: string) => one(admin.from("subscription_orders").select("*").eq("id", id).single());
export const noticeById = (id: string) => one(admin.from("subscription_notices").select("*").eq("id", id).single());

export const syncSubscription = (sub: any, userId: string | null) =>
  syncOrder({ sub, userId, plan: planOfPrice(priceOf(sub)?.id, prices), db });

async function sendMail(to: string, toName: string | null, mail: { subject: string; html: string; text: string }) {
  const key = env("BREVO_API_KEY");
  if (!key) return false;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { name: "ALTARIS", email: env("MAIL_FROM") ?? "noreply@altaris-climb.com" },
      to: [{ email: to, name: toName || undefined }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text }),
  });
  return res.ok;
}

/** Sends once: the sent date is set first, and taken back if the e-mail did not leave, so that contract-jobs retries. */
async function sendOnce(table: string, id: string, column: string, send: () => Promise<boolean>) {
  const { data } = await admin.from(table).update({ [column]: new Date().toISOString() }).eq("id", id).is(column, null).select("id");
  if (!data?.length) return false;
  const ok = await send().catch((e) => { console.error("mail", (e as Error)?.message ?? e); return false; });
  if (!ok) await admin.from(table).update({ [column]: null }).eq("id", id);
  return ok;
}

const person = async (userId: string | null) => userId
  ? (await admin.from("profiles").select("email, full_name, lang").eq("id", userId).maybeSingle()).data : null;

export async function sendConfirmation(order: any) {
  if (!order?.concluded_at || order.confirmation_sent_at) return;
  const p = await person(order.user_id);
  if (!p?.email) return;
  await sendOnce("subscription_orders", order.id, "confirmation_sent_at", () =>
    sendMail(p.email, p.full_name, contractMail("order", { order, name: p.full_name, lang: p.lang, site: SITE, seller: env("SELLER_IDENTITY") } as any)));
}

export async function sendReminder(order: any, deadline: string, price: { amount: number; currency: string }) {
  const p = await person(order.user_id);
  if (!p?.email) return false;
  const ok = await sendMail(p.email, p.full_name, contractMail("reminder", { order, price, name: p.full_name, lang: p.lang, site: SITE } as any));
  if (ok) await db.updateOrder(order.id, { reminder_for: deadline, reminder_sent_at: new Date().toISOString() });
  return ok;
}

/** Stripe, then the refund (if automatic), then the e-mail. Whatever fails is noted and done again by contract-jobs. */
export async function processNotice(id: string) {
  let notice = await noticeById(id);
  const order = await orderById(notice.order_id);
  try {
    if (!notice.settled_at) notice = await settleNotice({ notice, order, stripe, db } as any);
    // Off until the owner of ALTARIS decides who issues refunds (README §5): the amount stays "due".
    if (env("REFUND_MODE") === "auto") notice = await payRefund({ notice, order, stripe, db });
  } catch (e) {
    console.error("notice", id, (e as Error)?.message ?? e);
    notice = await db.updateNotice(id, { last_error: String((e as Error)?.message ?? e).slice(0, 300) });
  }
  // A withdrawal is acknowledged at once. A cancellation is confirmed with its end date, so once Stripe has it.
  if (!notice.ack_sent_at && (notice.kind === "withdrawal" || notice.settled_at)) {
    const p = await person(order.user_id);
    await sendOnce("subscription_notices", id, "ack_sent_at", () =>
      sendMail(notice.email, notice.name, contractMail(notice.kind, { order, notice, name: notice.name, lang: p?.lang, site: SITE } as any)));
  }
  return noticeById(id);
}
