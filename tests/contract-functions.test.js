/* ALTARIS™ — parcours d'abonnement à travers les Edge Functions, chargées sous Node :
   `Deno`, le client Supabase, Stripe et Brevo sont remplacés par des doublures.
   © 2026 ALTARIS™. All rights reserved. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { canCancel, canWithdraw, currentOrder, isSubscribed, notStarted, stuckNotices } from "../src/domain/contract.js";

registerHooks({
  resolve: (spec, ctx, next) => spec.startsWith("npm:@supabase/")
    ? { url: "data:text/javascript,export const createClient = (...a) => globalThis.__client(...a);", shortCircuit: true } : next(spec, ctx)
});
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", CRON_SECRET: "cron",
  STRIPE_SECRET_KEY: "sk_test", STRIPE_WEBHOOK_SECRET: "whsec", STRIPE_PRICE_STANDARD: "price_std", STRIPE_PRICE_STANDARD_YEAR: "price_std_y",
  STRIPE_PRICE_PREMIUM: "price_pre", SITE_URL: "https://site", BREVO_API_KEY: "brevo", SELLER_IDENTITY: "ALTARIS SAS" };
let served = null;
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { served = h; } };

/* ---------- base ---------- */
const ME = "00000000-0000-0000-0000-0000000000c1", OTHER = "00000000-0000-0000-0000-0000000000c2";
let db, seq;
function query(table){
  const where = []; let patch = null, added = null, max = 1e9;
  const val = v => v === undefined ? null : v;
  const rows = () => db[table].filter(r => where.every(f => f(r))).slice(0, max);
  const run = () => {
    if (added){ const r = { id: "id-" + (++seq), requested_at: new Date().toISOString(), concluded_at: null, confirmation_sent_at: null, ends_at: null, status: "pending", ...added }; db[table].push(r); return [r]; }
    const list = rows(); if (patch) list.forEach(r => Object.assign(r, patch)); return list;
  };
  const add = f => { where.push(f); return q; };
  const q = {
    select: () => q, order: () => q, limit: n => { max = n; return q; },
    insert: r => { added = r; return q; }, update: p => { patch = p; return q; },
    eq: (k, v) => add(r => val(r[k]) === v), neq: (k, v) => add(r => val(r[k]) !== null && r[k] !== v), in: (k, l) => add(r => l.includes(r[k])),
    is: (k) => add(r => val(r[k]) === null), not: (k) => add(r => val(r[k]) !== null), lt: (k, v) => add(r => val(r[k]) !== null && r[k] < v),
    or: s => add(r => s.split(",").some(c => { const [k, op, v] = c.split("."); return op === "is" ? val(r[k]) === null : r[k] === v; })),
    single: async () => { const d = run(); return d.length === 1 ? { data: { ...d[0] }, error: null } : { data: null, error: new Error("not one row in " + table) }; },
    maybeSingle: async () => { const d = run(); return { data: d[0] ? { ...d[0] } : null, error: null }; },
    then: (ok, ko) => Promise.resolve({ data: run().map(r => ({ ...r })), error: null }).then(ok, ko)
  };
  return q;
}
globalThis.__client = () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) }, from: query });

/* ---------- Stripe et Brevo ---------- */
let S, mails, down;
const PRICES = { price_std: [990, "month"], price_std_y: [9900, "year"], price_pre: [4900, "month"] };
const price = id => ({ id, unit_amount: PRICES[id][0], currency: "eur", recurring: { interval: PRICES[id][1] } });
const list = data => ({ data });
function stripeReply(method, path, p){
  const [route, qs] = path.split("?"), q = new URLSearchParams(qs), [what, id] = route.split("/");
  if (what === "prices") return price(id);
  if (route === "customers") return { id: "cus_1" };
  if (route === "checkout/sessions" && method === "GET") return list(S.sessions.filter(s => s.status === "open"));
  if (route.startsWith("checkout/sessions/")) return Object.assign(S.sessions.find(s => route.includes(s.id)), { status: "expired" });
  if (route === "checkout/sessions"){ const s = { id: "cs_" + (S.sessions.length + 1), status: "open", params: p, url: "https://stripe/pay" }; S.sessions.push(s); return s; }
  if (route === "subscriptions") return list(Object.values(S.subs));
  if (what === "subscriptions"){
    const s = S.subs[id];
    if (method === "DELETE") Object.assign(s, { status: "canceled", ended_at: Math.floor(Date.now() / 1000) });
    if (method === "POST") s.cancel_at_period_end = p.get("cancel_at_period_end") === "true";
    return s;
  }
  if (route === "invoices") return list(S.paid ? [{ id: "in_1", amount_paid: S.paid }] : []);
  if (route === "invoice_payments") return list([{ amount_paid: S.paid, payment: { payment_intent: "pi_" + q.get("invoice") } }]);
  if (route === "refunds" && method === "GET") return list(S.refunds);
  if (route === "refunds"){ const r = { id: "re_" + (S.refunds.length + 1), status: S.refuse ? "failed" : "succeeded", created: Math.ceil(Date.now() / 1000), amount: Number(p.get("amount")), metadata: { notice_id: p.get("metadata[notice_id]") } }; S.refunds.push(r); return r; }
  throw new Error(method + " " + path);
}
globalThis.fetch = async (url, o) => {
  const stripe = String(url).startsWith("https://api.stripe.com/v1/");
  if (down === (stripe ? "stripe" : "brevo")) return { ok: false, status: 500, json: async () => ({ error: { message: "down" } }) };
  if (!stripe){ mails.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; }
  const data = stripeReply(o.method, String(url).slice(26), new URLSearchParams(o.body || ""));
  return { ok: true, json: async () => JSON.parse(JSON.stringify(data)) };
};

const FN = {};
for (const n of ["checkout", "contract", "contract-jobs", "stripe-webhook"]){ served = null; await import("../supabase/functions/" + n + "/index.ts"); FN[n] = served; }
const post = async (name, body, headers) => {
  const r = await FN[name](new Request("https://f/", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }));
  const text = await r.text(); let data = text; try{ data = JSON.parse(text); }catch(e){}
  return { status: r.status, data };
};
async function event(type, object){
  const body = JSON.stringify({ type, data: { object } }), ts = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("whsec"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + "." + body))).toString("hex");
  return post("stripe-webhook", body, { "stripe-signature": "t=" + ts + ",v1=" + mac });
}
const cron = () => post("contract-jobs", {}, { "x-cron-secret": "cron" });
const DAY = 86400000, now = () => Math.floor(Date.now() / 1000);

beforeEach(() => {
  seq = 0; mails = []; down = null; S = { sessions: [], subs: {}, refunds: [], paid: 0 };
  db = { subscription_orders: [], subscription_notices: [],
    profiles: [{ id: ME, email: "lou@x.fr", full_name: "Lou MARTIN", role: "student", lang: "fr", plan: "trial", stripe_customer_id: null }] };
});
const order = () => db.subscription_orders[0], me = () => db.profiles[0];
/** Commande puis paiement, comme le font l'écran et Stripe. */
async function subscribe({ plan = "premium", period = "month", startNow = true, daysAgo = 0 } = {}){
  const quote = (await post("checkout", { plan, period, preview: true })).data;
  const r = await post("checkout", { plan, period, startNow, amount: quote.amount, termsVersion: "v1" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const p = S.sessions.at(-1).params, start = now() - daysAgo * 86400, trialEnd = Number(p.get("subscription_data[trial_end]")) || null;
  S.sessions.at(-1).status = "complete"; S.paid = startNow ? quote.amount : 0;
  const sub = S.subs.sub_1 = { id: "sub_1", customer: "cus_1", status: startNow ? "active" : "trialing", created: start,
    metadata: { user_id: p.get("subscription_data[metadata][user_id]"), order_id: p.get("subscription_data[metadata][order_id]"), start_now: p.get("subscription_data[metadata][start_now]") },
    items: { data: [{ price: price(p.get("line_items[0][price]")), current_period_start: start, current_period_end: trialEnd || start + (period === "year" ? 365 : 30) * 86400 }] } };
  assert.equal((await event("customer.subscription.created", sub)).status, 200);
  return { quote, params: p };
}
/** Ce que fait give_notice() dans la base (règles testées dans rls.sql). */
function declare(kind, over){
  const n = { id: "n1", order_id: order().id, user_id: ME, kind, name: "Lou MARTIN", email: "lou@x.fr", given_at: new Date().toISOString(),
    refund_status: "none", settled_at: null, ack_sent_at: null, ...over };
  db.subscription_notices.push(n); return n;
}

test("commande : demande expresse enregistrée, formule ouverte, confirmation envoyée une seule fois", async () => {
  const { quote, params } = await subscribe();
  assert.equal(quote.amount, 4900);
  assert.equal(order().start_now, true); assert.equal(order().terms_version, "v1"); assert.equal(order().amount, 4900);
  assert.ok(!params.has("subscription_data[trial_end]"));
  assert.match(params.get("custom_text[submit][message]"), /obligation de paiement/);
  assert.equal(me().plan, "premium"); assert.ok(order().concluded_at && order().withdraw_until);
  await event("checkout.session.completed", { subscription: "sub_1", customer: "cus_1", client_reference_id: ME });
  assert.equal(mails.length, 1); assert.equal(mails[0].to[0].email, "lou@x.fr");
  assert.match(mails[0].textContent, /demandé expressément/); assert.match(mails[0].textContent, /ALTARIS SAS/);
});

test("sans la demande : rien n'est débité et la formule reste fermée jusqu'à la fin du délai", async () => {
  const { quote, params } = await subscribe({ startNow: false });
  const trialEnd = Number(params.get("subscription_data[trial_end]")) * 1000;
  assert.equal(trialEnd, Date.parse(quote.startsAt)); assert.ok(trialEnd > Date.now() + 14 * DAY);
  assert.equal(me().plan, "trial"); assert.equal(me().subscription_status, "trialing");
  assert.ok(notStarted(order())); assert.ok(isSubscribed(me().subscription_status));
  S.subs.sub_1.status = "active"; await event("customer.subscription.updated", S.subs.sub_1);
  assert.equal(me().plan, "premium");
});

test("commande refusée : prix changé, demande absente, abonnement déjà en cours ; page oubliée fermée", async () => {
  const base = { plan: "premium", period: "month", startNow: true, amount: 4900, termsVersion: "v1" };
  assert.deepEqual((await post("checkout", { ...base, amount: 3900 })).data, { error: "price_changed" });
  assert.equal((await post("checkout", { ...base, startNow: undefined })).status, 400);
  assert.equal(db.subscription_orders.length, 0);
  await post("checkout", base); await post("checkout", base);
  assert.deepEqual(S.sessions.map(s => s.status), ["expired", "open"]);
  S.subs.sub_9 = { id: "sub_9", status: "active" };
  assert.deepEqual((await post("checkout", base)).data, { error: "already" });
});

test("rétractation après 6 jours : arrêt, remboursement au prorata, accusé de réception", async () => {
  await subscribe({ daysAgo: 6 }); mails = [];
  assert.ok(canWithdraw(currentOrder(db.subscription_orders), []));
  declare("withdrawal");
  const { data } = await post("contract", { notice: "n1" });
  assert.equal(S.subs.sub_1.status, "canceled");
  assert.deepEqual(S.refunds.map(r => r.amount), [3920]);
  assert.equal(data.notice.refund_status, "done"); assert.ok(data.notice.ack_sent_at);
  assert.equal(mails.length, 1); assert.match(mails[0].subject, /rétractation/);
  await event("customer.subscription.deleted", S.subs.sub_1);
  assert.equal(me().plan, "trial"); assert.equal(isSubscribed(me().subscription_status), false, "peut s'abonner de nouveau");
  await post("contract", { notice: "n1" }); await cron();
  assert.equal(S.refunds.length, 1); assert.equal(mails.length, 1);
});

test("remboursement rejeté par Stripe : il reste dû, l'admin le voit, puis il est repris", async () => {
  await subscribe({ daysAgo: 6 }); declare("withdrawal"); S.refuse = true;
  const { data } = await post("contract", { notice: "n1" });
  assert.deepEqual([data.notice.refund_status, data.notice.last_error], ["due", "refund failed"]);
  assert.equal(stuckNotices(db.subscription_notices, Date.now() + 2 * 3600000).length, 1);
  S.refuse = false; await cron();
  assert.deepEqual(S.refunds.map(r => [r.amount, r.status]), [[3920, "failed"], [3920, "succeeded"]]);
  assert.equal(stuckNotices(db.subscription_notices, Date.now() + 2 * 3600000).length, 0);
});

test("remboursement fait à la main dans Stripe : reconnu, jamais payé deux fois", async () => {
  await subscribe({ daysAgo: 6 }); declare("withdrawal"); S.refuse = true; await post("contract", { notice: "n1" }); S.refuse = false;
  S.refunds.push({ id: "re_main", status: "succeeded", created: now() + 60, amount: 3920, metadata: {} });
  await cron();
  assert.equal(S.refunds.length, 2);
  assert.deepEqual([db.subscription_notices[0].refund_status, db.subscription_notices[0].refund_ids], ["done", ["re_main"]]);
});

test("un geste commercial antérieur à la rétractation ne remplace pas le remboursement dû", async () => {
  await subscribe({ daysAgo: 6 }); S.paid = 9800;
  S.refunds.push({ id: "re_old", status: "succeeded", created: now() - 86400, amount: 4900, metadata: {} });
  declare("withdrawal"); await post("contract", { notice: "n1" });
  assert.deepEqual(S.refunds.map(r => r.amount), [4900, 7840]);
});

test("Stripe en panne : l'accusé part quand même, et la suite est reprise toute seule", async () => {
  await subscribe(); mails = []; declare("withdrawal"); down = "stripe";
  const { data } = await post("contract", { notice: "n1" });
  assert.equal(data.notice.settled_at, null); assert.equal(data.notice.last_error, "down"); assert.equal(mails.length, 1);
  down = null; assert.equal((await cron()).data.notices, 1);
  assert.deepEqual(S.refunds.map(r => r.amount), [4900]); assert.equal(mails.length, 1);
  assert.equal(db.subscription_notices[0].last_error, null);
});

test("résiliation : fin de période, e-mail avec la date ; e-mail en panne : repris", async () => {
  await subscribe({ daysAgo: 20 }); mails = []; declare("cancellation"); down = "brevo";
  let r = await post("contract", { notice: "n1" });
  assert.equal(S.subs.sub_1.cancel_at_period_end, true); assert.equal(S.subs.sub_1.status, "active");
  assert.equal(r.data.notice.ack_sent_at, null, "jamais annoncé comme envoyé"); assert.equal(S.refunds.length, 0);
  assert.equal(canCancel(order(), db.subscription_notices), false);
  down = null; await cron();
  assert.equal(mails.length, 1); assert.match(mails[0].textContent, /prend fin le/); assert.ok(db.subscription_notices[0].ack_sent_at);
});

test("la déclaration de quelqu'un d'autre est refusée", async () => {
  await subscribe(); declare("withdrawal", { user_id: OTHER });
  assert.equal((await post("contract", { notice: "n1" })).status, 403);
  assert.equal(S.subs.sub_1.status, "active");
});

test("abonnement plus ancien que ces écrans : contrat retrouvé, sans fausse demande expresse", async () => {
  me().stripe_customer_id = "cus_1";
  S.subs.sub_1 = { id: "sub_1", customer: "cus_1", status: "active", created: now() - 90 * 86400, metadata: {}, items: { data: [{ price: price("price_std"), current_period_end: now() + 86400 }] } };
  assert.equal((await post("contract", {})).data.orders, 1);
  assert.equal(order().start_now, null); assert.equal(order().plan, "standard"); assert.equal(order().user_id, ME);
  await cron(); assert.equal(mails.length, 0, "pas de confirmation de commande des mois après");
});

test("fin d'un ancien abonnement : ne ferme pas celui qui l'a remplacé", async () => {
  await subscribe();
  const old = { id: "sub_0", customer: "cus_1", status: "canceled", created: now() - 86400 * 40, metadata: { user_id: ME }, items: { data: [{ price: price("price_std") }] } };
  S.subs.sub_0 = old; await event("customer.subscription.deleted", old);
  assert.equal(me().plan, "premium"); assert.equal(me().subscription_status, "active");
});

test("compte supprimé avant l'événement de Stripe : la fin est notée, sans lien vers un compte disparu", async () => {
  await subscribe();
  Object.assign(S.subs.sub_1, { status: "canceled", ended_at: now() });
  order().user_id = null; db.profiles = [];              // ce que fait la suppression du compte
  assert.equal((await event("customer.subscription.deleted", S.subs.sub_1)).status, 200);
  assert.equal(order().status, "canceled"); assert.ok(order().ends_at);
  /* Abonnement plus ancien que les contrats : user_id viserait un profil absent (clé étrangère). */
  db.subscription_orders = [];
  assert.equal((await event("customer.subscription.deleted", S.subs.sub_1)).status, 200);
  assert.equal(order().user_id, null);
});

test("webhook : le statut suit l'abonnement d'un grimpeur devenu coach, sans toucher son rôle", async () => {
  Object.assign(me(), { role: "teacher", plan: "standard", trial_ends_at: null, subscription_status: "active", stripe_customer_id: "cus_1" });
  const other = { id: OTHER, role: "student", plan: "premium", subscription_status: "active" };
  db.profiles.push(other);
  const sub = S.subs.sub_1 = { id: "sub_1", customer: "cus_1", status: "canceled", created: now() - 86400, ended_at: now(), metadata: { user_id: ME }, items: { data: [{ price: price("price_std") }] } };
  assert.equal((await event("customer.subscription.deleted", sub)).status, 200);
  assert.equal(me().subscription_status, "canceled");
  assert.equal(me().role, "teacher");
  assert.equal(me().plan, "trial", "redevenu grimpeur, il n'a plus la formule payante");
  assert.ok(me().trial_ends_at);
  assert.deepEqual([other.plan, other.subscription_status], ["premium", "active"]);
});

test("rappel annuel : une fois, avec le prix à venir ; pas si résilié, mensuel ou trop tôt", async () => {
  await subscribe({ plan: "standard", period: "year" }); mails = [];
  const item = S.subs.sub_1.items.data[0];
  const endIn = d => { item.current_period_end = now() + d * 86400; order().period_end = new Date(item.current_period_end * 1000).toISOString(); };
  endIn(80); await cron(); assert.equal(mails.length, 0, "trop tôt");
  endIn(50); item.price = { ...item.price, unit_amount: 10900 };
  down = "brevo"; await cron(); assert.equal(order().reminder_for ?? null, null, "pas parti : pas noté");
  down = null; assert.equal((await cron()).data.reminders, 1);
  assert.match(mails[0].textContent, /109,00/); assert.match(mails[0].htmlContent, /Date limite pour refuser/);
  await cron(); assert.equal(mails.length, 1);
  order().reminder_for = null; S.subs.sub_1.cancel_at_period_end = true; await cron(); assert.equal(mails.length, 1, "déjà résilié");
  order().ends_at = null; S.subs.sub_1.cancel_at_period_end = false; endIn(20); assert.equal((await cron()).data.late, 1);
  assert.equal(mails.length, 1);
});

test("les reprises exigent le secret", async () => {
  assert.equal((await post("contract-jobs", {}, { "x-cron-secret": "non" })).status, 403);
});

test("écran : la journée du dernier jour compte encore, à l'heure de Paris", () => {
  const o = { id: "o", concluded_at: "2026-10-01T08:00:00Z", withdraw_until: "2026-10-15", status: "active" };
  assert.ok(canWithdraw(o, [], Date.parse("2026-10-15T21:59:00Z")));
  assert.ok(!canWithdraw(o, [], Date.parse("2026-10-15T22:01:00Z")));
  assert.ok(!canWithdraw(o, [{ order_id: "o", kind: "withdrawal", given_at: "x" }], Date.parse("2026-10-02")));
  assert.equal(currentOrder([{ id: "p", concluded_at: null }]), null, "jamais payée : pas un contrat");
  assert.ok(!canCancel({ ...o, ends_at: "2026-11-01" }, []));
  const n = { given_at: "2026-10-02T08:00:00Z", settled_at: "x", ack_sent_at: "x", refund_status: "due" }, at = Date.parse("2026-10-02T10:00:00Z");
  assert.equal(stuckNotices([n, { ...n, refund_status: "done" }], at).length, 1, "remboursement resté en plan : signalé à l'admin");
  assert.equal(stuckNotices([n], at - 3600000).length, 0, "la reprise automatique d'abord");
});
