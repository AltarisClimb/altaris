/* ALTARIS™ — rétractation, résiliation, reconduction : dates, montants, étapes, e-mails
   © 2026 ALTARIS™. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deferredStart, isHoliday, monthsBefore, parisDate, refundOf, reminderState, renewalDeadline, spreadRefund, withdrawUntil } from "../supabase/functions/_shared/contract.js";
import { orderPatch, payRefund, settleNotice, syncOrder } from "../supabase/functions/_shared/contract-flow.js";
import { contractMail } from "../supabase/functions/_shared/contract-mail.js";
import { planFromSubscription } from "../supabase/functions/_shared/stripe.js";

const ms = (s) => Date.parse(s), sec = (s) => ms(s) / 1000;

/* ---------- délai de rétractation ---------- */
test("14 jours à partir du lendemain, à l'heure de Paris", () => {
  assert.equal(withdrawUntil(ms("2026-10-07T10:00:00Z")), "2026-10-21");
  assert.equal(withdrawUntil(ms("2026-10-06T22:30:00Z")), "2026-10-21", "déjà le 7 à Paris");
});

test("un délai qui finit un week-end ou un jour férié va au jour ouvrable suivant", () => {
  assert.equal(withdrawUntil(ms("2026-10-03T10:00:00Z")), "2026-10-19", "samedi 17 → lundi 19");
  assert.equal(withdrawUntil(ms("2026-12-11T10:00:00Z")), "2026-12-28", "25 décembre, puis le week-end");
  assert.equal(withdrawUntil(ms("2027-03-15T10:00:00Z")), "2027-03-30", "lundi de Pâques");
});

test("jours fériés mobiles", () => {
  for (const d of ["2026-04-06", "2026-05-14", "2026-05-25", "2027-03-29", "2027-05-06", "2027-05-17"]) assert.ok(isHoliday(d), d);
  for (const d of ["2026-04-05", "2026-04-07", "2026-12-24"]) assert.ok(!isHoliday(d), d);
});

test("sans demande expresse, le service commence après le délai, même payé une heure plus tard", () => {
  const now = ms("2026-10-06T21:30:00Z");                      // 23 h 30 à Paris : payé après minuit, le délai se décale
  const start = deferredStart(now, 3600000);
  assert.equal(new Date(start).toISOString(), "2026-10-21T22:00:00.000Z", "22 octobre, 0 h à Paris");
  assert.ok(parisDate(start) > withdrawUntil(now + 3600000));
});

/* ---------- montants ---------- */
const month = { start: ms("2026-10-01T08:00:00Z"), end: ms("2026-10-31T08:00:00Z") };     // 30 jours
test("remboursement au prorata, seulement si le démarrage immédiat a été demandé", () => {
  const at = ms("2026-10-07T20:00:00Z");                       // 6 jours entiers
  assert.deepEqual(refundOf({ paid: 4900, startNow: true, ...month, at }), { owed: 980, refund: 3920, used: 6, total: 30 });
  assert.equal(refundOf({ paid: 4900, startNow: false, ...month, at }).refund, 4900);
  assert.equal(refundOf({ paid: 4900, startNow: null, ...month, at }).refund, 4900, "jamais demandé : rien n'est dû");
  assert.equal(refundOf({ paid: 4900, startNow: true, ...month, at: month.start + 3600000 }).refund, 4900, "le premier jour");
  assert.equal(refundOf({ paid: 990, startNow: true, ...month, at }).owed, 198);
  assert.equal(refundOf({ paid: 0, startNow: true, ...month, at }).refund, 0, "code promo à 100 %");
  assert.equal(refundOf({ paid: 1000, startNow: true, start: null, end: null, at }).refund, 1000, "période inconnue : tout");
});

test("remboursement réparti sur les paiements, sans dépasser aucun d'eux", () => {
  const p = [{ intent: "pi_2", amount: 3000 }, { intent: "pi_1", amount: 1000 }];
  assert.deepEqual(spreadRefund(p, 3500), { parts: [{ intent: "pi_2", amount: 3000 }, { intent: "pi_1", amount: 500 }], missing: 0 });
  assert.equal(spreadRefund(p, 5000).missing, 1000);
});

/* ---------- reconduction annuelle ---------- */
test("rappel : entre trois mois et un mois avant la date limite", () => {
  const end = ms("2027-05-31T08:00:00Z");
  assert.equal(renewalDeadline(end), "2027-05-30");
  assert.equal(monthsBefore("2027-05-31", 3), "2027-02-28");
  assert.equal(monthsBefore("2027-01-15", 2), "2026-11-15");
  const at = (d) => reminderState(end, ms(d + "T12:00:00Z")).state;
  assert.equal(at("2027-03-29"), "early");
  assert.equal(at("2027-03-30"), "due");
  assert.equal(at("2027-04-29"), "due");
  assert.equal(at("2027-04-30"), "late");
  /* Quelle que soit la date, l'envoi tombe dans la fenêtre de la loi. */
  for (let i = 0; i < 366; i += 5){
    const e = ms("2027-01-01T08:00:00Z") + i * 86400000, dl = renewalDeadline(e);
    for (let k = 20; k < 100; k++){
      const now = e - k * 86400000;
      if (reminderState(e, now).state !== "due") continue;
      assert.ok(parisDate(now) >= monthsBefore(dl, 3) && parisDate(now) < monthsBefore(dl, 1), dl + " " + parisDate(now));
    }
  }
});

/* ---------- étapes, avec un faux Stripe ---------- */
function world(over = {}){
  const w = {
    calls: [], refunds: [],
    sub: { id: "sub_1", status: "active", created: sec("2026-10-01T08:00:00Z"), metadata: { user_id: "u", order_id: "o", start_now: "1" },
      items: { data: [{ current_period_start: month.start / 1000, current_period_end: month.end / 1000,
        price: { id: "price_p", unit_amount: 4900, currency: "eur", recurring: { interval: "month" } } }] } },
    order: { id: "o", start_now: true, stripe_subscription_id: "sub_1", concluded_at: "2026-10-01T08:00:00Z" },
    notice: { id: "n", order_id: "o", kind: "withdrawal", given_at: "2026-10-07T20:00:00Z", refund_status: "none", settled_at: null },
    ...over
  };
  w.stripe = async (method, path, params, key) => {
    w.calls.push(method + " " + path.split("?")[0]);
    if (w.fail && w.fail(method, path)) throw new Error("stripe down");
    if (path.startsWith("subscriptions/")){
      if (method === "DELETE") Object.assign(w.sub, { status: "canceled", ended_at: sec("2026-10-07T20:00:05Z") });
      if (method === "POST") w.sub.cancel_at_period_end = params.cancel_at_period_end === "true";
      return { ...w.sub };
    }
    if (path.startsWith("invoices?")) return { data: [{ id: "in_1", amount_paid: 4900 }, { id: "in_0", amount_paid: 0 }] };
    if (path.startsWith("invoice_payments?")) return { data: [{ amount_paid: 4900, payment: { type: "payment_intent", payment_intent: "pi_1" } }] };
    if (path.startsWith("refunds?")) return { data: w.refunds.slice() };
    if (path === "refunds"){ const r = { id: "re_" + (w.refunds.length + 1), status: "succeeded", key, ...params }; w.refunds.push(r); return r; }
    throw new Error("unexpected " + method + " " + path);
  };
  w.db = {
    findOrder: async () => w.order, insertOrder: async (row) => (w.order = { id: "new", ...row }),
    updateOrder: async (id, p) => Object.assign(w.order, p), updateNotice: async (id, p) => Object.assign(w.notice, p)
  };
  w.settle = () => settleNotice({ notice: w.notice, order: w.order, stripe: w.stripe, db: w.db });
  w.refund = () => payRefund({ notice: w.notice, order: w.order, stripe: w.stripe, db: w.db });
  return w;
}

test("rétractation : l'abonnement s'arrête tout de suite, le montant est calculé à la date de la déclaration", async () => {
  const w = world(); await w.settle();
  assert.equal(w.sub.status, "canceled");
  assert.equal(w.notice.refund_amount, 3920); assert.equal(w.notice.refund_status, "due");
  assert.equal(w.order.status, "canceled"); assert.ok(w.order.ends_at);
  assert.equal(w.refunds.length, 0, "calculer n'est pas rembourser");
});

test("remboursement : une seule fois, même relancé", async () => {
  const w = world(); await w.settle(); await w.refund();
  assert.equal(w.refunds.length, 1);
  assert.equal(w.refunds[0].amount, 3920); assert.equal(w.refunds[0].metadata.notice_id, "n"); assert.ok(w.refunds[0].key);
  assert.equal(w.notice.refund_status, "done"); assert.deepEqual(w.notice.refund_ids, ["re_1"]);
  await w.refund(); assert.equal(w.refunds.length, 1);
  w.notice.refund_status = "due";                              // l'écriture en base a été perdue après le paiement
  await w.refund();
  assert.equal(w.refunds.length, 1, "le remboursement déjà fait est reconnu"); assert.equal(w.notice.refund_status, "done");
});

test("Stripe indisponible : rien n'est marqué comme fait, et la reprise aboutit", async () => {
  const w = world({ fail: (m) => m === "DELETE" });
  await assert.rejects(w.settle()); assert.equal(w.notice.settled_at, null);
  w.fail = null; await w.settle(); assert.ok(w.notice.settled_at);
  w.calls.length = 0; w.notice.settled_at = null; await w.settle();
  assert.ok(!w.calls.includes("DELETE subscriptions/sub_1"), "déjà arrêté : pas une seconde fois");
});

test("résiliation : fin de la période payée, sans arrêt immédiat ni remboursement", async () => {
  const w = world(); w.notice.kind = "cancellation"; await w.settle(); await w.refund();
  assert.equal(w.sub.status, "active"); assert.equal(w.sub.cancel_at_period_end, true);
  assert.equal(w.notice.effective_at, new Date(month.end).toISOString()); assert.equal(w.order.ends_at, w.notice.effective_at);
  assert.equal(w.refunds.length, 0); assert.ok(!w.calls.some(c => c.startsWith("DELETE")));
});

test("contrat : conclu au paiement, et recréé pour un abonnement plus ancien", async () => {
  const w = world(); w.order = { id: "o", start_now: false, stripe_subscription_id: null, concluded_at: null };
  await syncOrder({ sub: { ...w.sub, status: "incomplete" }, plan: "premium", userId: "u", db: w.db });
  assert.equal(w.order.concluded_at, null, "paiement non abouti : pas de contrat");
  await syncOrder({ sub: w.sub, plan: "premium", userId: "u", db: w.db });
  assert.equal(w.order.concluded_at, "2026-10-01T08:00:00.000Z"); assert.equal(w.order.withdraw_until, "2026-10-15");
  assert.equal(w.order.start_now, false);
  w.order = null;
  const old = await syncOrder({ sub: w.sub, plan: "premium", userId: "u", db: w.db });
  assert.equal(old.start_now, null); assert.equal(old.period, "month"); assert.equal(old.amount, 4900);
});

test("dates de fin et de période, dans les anciennes et les nouvelles versions de Stripe", () => {
  const end = sec("2027-01-01T00:00:00Z"), iso = "2027-01-01T00:00:00.000Z";
  assert.equal(orderPatch({ status: "active", current_period_end: end }).period_end, iso);
  assert.deepEqual(orderPatch({ status: "active", cancel_at_period_end: true, items: { data: [{ current_period_end: end }] } }), { status: "active", period_end: iso, ends_at: iso });
  assert.equal(orderPatch({ status: "active", items: { data: [{ current_period_end: end }] } }).ends_at, null);
});

test("commande sans démarrage immédiat : la formule n'ouvre pas pendant les 14 jours", () => {
  const prices = { standard: "price_s", premium: "price_p" }, items = { data: [{ price: { id: "price_p" } }] };
  assert.equal(planFromSubscription({ status: "trialing", metadata: { start_now: "0" }, items }, prices).waiting, true);
  assert.equal(planFromSubscription({ status: "active", metadata: { start_now: "0" }, items }, prices).waiting, undefined);
  assert.equal(planFromSubscription({ status: "trialing", items }, prices).plan, "premium");
});

/* ---------- e-mails ---------- */
const order = { id: "0a1b", plan: "premium", period: "year", amount: 49000, currency: "eur", start_now: true, requested_at: "2026-10-01T07:59:00Z",
  concluded_at: "2026-10-01T08:00:00Z", withdraw_until: "2026-10-15", period_end: "2027-10-01T08:00:00Z" };
const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ");
const mail = (kind, x) => { const m = contractMail(kind, { order, name: "Lou <b>", lang: "fr", site: "https://app.test", ...x }); return { ...m, text: plain(m.text), html: plain(m.html) }; };

test("confirmation de commande : prix, reconduction, demande expresse, délai et formulaire", () => {
  const m = mail("order", { seller: "ALTARIS, 1 rue X" });
  for (const s of ["490,00 € par an", "renouvelé automatiquement", "demandé expressément", "15 octobre 2026", "Renoncer au contrat ici",
    "https://app.test/?contract=withdraw", "À l'attention de ALTARIS, 1 rue X", "Résilier votre contrat"]) assert.ok(m.text.includes(s), s);
  assert.ok(m.html.includes("Lou &lt;b&gt;") && !m.html.includes("Lou <b>"));
  const later = mail("order", { order: { ...order, start_now: false, period_end: "2026-10-15T22:00:00Z" } });
  assert.ok(later.text.includes("le 16 octobre 2026") && !later.text.includes("demandé expressément"));
});

test("accusé de rétractation : contenu, date et heure, remboursement", () => {
  const notice = { kind: "withdrawal", name: "Lou", email: "l@x.fr", given_at: "2026-10-07T20:05:00Z", settled_at: "2026-10-07T20:05:03Z", refund_amount: 48194 };
  const m = mail("withdrawal", { notice });
  for (const s of ["7 octobre 2026 à 22:05", "Je renonce au contrat", "Lou", "l@x.fr", "0a1b", "481,94 €", "21 octobre 2026"]) assert.ok(m.text.includes(s), s);
  assert.ok(mail("withdrawal", { notice: { ...notice, settled_at: null } }).text.includes("au plus tard le 21 octobre 2026"), "Stripe en panne : la date reste due");
  assert.ok(mail("withdrawal", { notice, lang: "en" }).text.includes("7 October 2026 at 22:05 (Paris time)"));
});

test("résiliation : date de fin ; reconduction : date limite dans un encadré", () => {
  const c = mail("cancellation", { notice: { kind: "cancellation", name: "Lou", given_at: "2026-10-07T20:05:00Z", effective_at: "2027-10-01T08:00:00Z" } });
  assert.ok(c.text.includes("prend fin le 1er octobre 2027") && c.text.includes("7 octobre 2026 à 22:05"));
  const r = mail("reminder", { price: { amount: 52000, currency: "eur" } });
  assert.match(r.html, /<p style="border:2px solid[^>]+>Date limite pour refuser le renouvellement : 30 septembre 2027 inclus\.<\/p>/);
  assert.ok(r.text.includes("520,00 €"), "le prix à venir, pas l'ancien");
});

test("chaque e-mail existe en français et en anglais, sans trou", () => {
  const notice = { kind: "x", name: "L", email: "l@x.fr", given_at: "2026-10-07T20:05:00Z", settled_at: "2026-10-07T20:05:03Z", effective_at: "2027-10-01T08:00:00Z", refund_amount: 1 };
  for (const lang of ["fr", "en"]) for (const k of ["order", "withdrawal", "cancellation", "reminder"]){
    const m = mail(k, { notice, lang, price: { amount: 1, currency: "eur" } });
    assert.ok(m.subject && !/undefined|null|NaN|Invalid/.test(m.subject + m.text + m.html), lang + " " + k);
  }
});
