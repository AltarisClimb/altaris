/* ALTARIS™ — Edge Functions chargées sous Node : elles sont écrites pour Deno, donc
   `Deno`, le client Supabase et web-push sont remplacés par des doublures.
   © 2026 ALTARIS™. All rights reserved. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../supabase/functions/", import.meta.url);
const SUPABASE = "data:text/javascript,export const createClient = (...a) => globalThis.__client(...a);";
/* Même refus que web-push 3.6.7 sans clé. */
const WEBPUSH = "data:text/javascript,export default { setVapidDetails(s, pub){ if (!pub) throw new Error('No key set vapidDetails.publicKey'); } };";
registerHooks({
  resolve(spec, ctx, next){
    if (spec.startsWith("npm:@supabase/")) return { url: SUPABASE, shortCircuit: true };
    if (spec.startsWith("npm:web-push")) return { url: WEBPUSH, shortCircuit: true };
    return next(spec, ctx);
  }
});

/* ---------- doublures ---------- */
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service",
              STRIPE_SECRET_KEY: "sk_test", STRIPE_WEBHOOK_SECRET: "whsec", STRIPE_PRICE_STANDARD: "price_std", SITE_URL: "https://site" };
let served = null;
globalThis.Deno = { env: { get: k => ENV[k] }, serve: h => { served = h; } };

const ME = "00000000-0000-0000-0000-0000000000c1", OTHER = "00000000-0000-0000-0000-0000000000c2";
let db, rpcs, stripeCalls, stripeReply;
beforeEach(() => {
  db = {}; rpcs = []; stripeCalls = [];
  stripeReply = () => ({ url: "https://stripe/session" });
});
globalThis.fetch = async (url, o) => {
  const call = o.method + " " + String(url).replace("https://api.stripe.com/v1/", "").split("?")[0];
  stripeCalls.push(call);
  return { ok: true, json: async () => stripeReply(call) };
};
let rpcReply = () => null;
globalThis.__client = () => ({
  auth: { getUser: async () => ({ data: { user: { id: ME } } }) },
  rpc: async (name, args) => { rpcs.push([name, args]); return { data: rpcReply(name), error: null }; },
  from: () => {
    let patch = null; const where = [];
    const rows = () => Object.values(db).filter(r => where.every(([k, v]) => r[k] === v));
    const run = () => { const r = rows(); if (patch) r.forEach(x => Object.assign(x, patch)); return { data: r[0] || null, error: null }; };
    const q = { select: () => q, update: p => { patch = p; return q; }, eq: (k, v) => { where.push([k, v]); return q; },
                single: async () => run(), maybeSingle: async () => run(), then: (ok, ko) => Promise.resolve(run()).then(ok, ko) };
    return q;
  }
});

/* Chaque fonction est chargée une seule fois, avant les tests (Node garde les modules en cache). */
const all = readdirSync(DIR).filter(d => d !== "_shared");
const FN = {}, failed = {};
for (const name of all){
  served = null;
  try{ await import(new URL(name + "/index.ts", DIR)); FN[name] = served; }
  catch(e){ failed[name] = e.message; }
}
const post = (h, body, headers) => h(new Request("https://f/", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body || {}) }));

/* ---------- chargement ---------- */
test("sans clés VAPID, seules les fonctions de notification refusent de démarrer", () => {
  assert.deepEqual(Object.keys(failed).sort(), ["notify", "remind"], JSON.stringify(failed));
  assert.match(failed.notify, /vapidDetails/);
  for (const name of all.filter(n => !failed[n])) assert.equal(typeof FN[name], "function", name);
});

test("les en-têtes CORS viennent tous de _shared/cors.js", () => {
  for (const f of [...all.map(n => n + "/index.ts"), "_shared/push.ts", "_shared/deletion.ts"]){
    const src = readFileSync(new URL(f, DIR), "utf8");
    assert.ok(!src.includes("Access-Control-Allow-Origin"), f);
  }
});

/* ---------- portail de facturation ---------- */
const portal = FN["billing-portal"];

test("portail : un grimpeur devenu coach y accède, un coach sans abonnement non", async () => {
  db.me = { id: ME, role: "teacher", stripe_customer_id: "cus_1" };
  const ok = await post(portal);
  assert.deepEqual([ok.status, await ok.json()], [200, { url: "https://stripe/session" }]);
  assert.deepEqual(stripeCalls, ["POST billing_portal/sessions"]);

  db.me = { id: ME, role: "teacher", stripe_customer_id: null }; stripeCalls = [];
  assert.equal((await post(portal)).status, 403);
  assert.deepEqual(stripeCalls, [], "aucun client Stripe créé pour un coach");
});

test("portail : un grimpeur sans client Stripe en obtient un", async () => {
  db.me = { id: ME, role: "student", stripe_customer_id: null };
  stripeReply = c => c === "POST customers" ? { id: "cus_new" } : { url: "u" };
  assert.equal((await post(portal)).status, 200);
  assert.equal(db.me.stripe_customer_id, "cus_new");
});

/* ---------- webhook ---------- */
const webhook = FN["stripe-webhook"];
async function event(type, object){
  const body = JSON.stringify({ type, data: { object } }), ts = Math.floor(Date.now() / 1000);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("whsec"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = Buffer.from(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + "." + body))).toString("hex");
  return post(webhook, body, { "stripe-signature": "t=" + ts + ",v1=" + mac });
}

test("webhook : le statut suit l'abonnement d'un grimpeur devenu coach, sans toucher son rôle", async () => {
  db.me = { id: ME, role: "teacher", plan: "standard", trial_ends_at: null, subscription_status: "active", stripe_customer_id: "cus_1" };
  db.other = { id: OTHER, role: "student", plan: "premium", subscription_status: "active" };
  const sub = { id: "sub_1", customer: "cus_1", status: "canceled", metadata: { user_id: ME }, items: { data: [{ price: { id: "price_std" } }] } };
  stripeReply = () => sub;
  assert.equal((await event("customer.subscription.deleted", sub)).status, 200);
  assert.equal(db.me.subscription_status, "canceled");
  assert.equal(db.me.role, "teacher");
  assert.equal(db.me.plan, "trial", "redevenu grimpeur, il n'a plus la formule payante");
  assert.ok(db.me.trial_ends_at);
  assert.deepEqual([db.other.plan, db.other.subscription_status], ["premium", "active"]);
});

/* ---------- suppression par un admin ---------- */
const adminDelete = FN["admin-delete-user"], selfDelete = FN["delete-account"];

test("suppression par un admin : le compte visé, et seulement lui", async () => {
  db.me = { id: ME, role: "admin" };
  db.other = { id: OTHER, role: "student", subscription_status: "active", stripe_customer_id: "cus_2" };
  rpcReply = n => n === "account_storage_files" ? [] : null;
  stripeReply = c => ({ data: c === "GET subscriptions" ? [{ id: "sub_2", status: "active" }] : [] });
  const r = await post(adminDelete, { userId: OTHER });
  assert.deepEqual([r.status, await r.json()], [200, { deleted: true, canceled: 1 }]);
  assert.ok(stripeCalls.includes("DELETE subscriptions/sub_2"));
  assert.equal(db.other.subscription_status, "canceled");
  assert.deepEqual(rpcs, ["admin_deletion_block", "account_storage_files", "admin_delete_user"].map(n => [n, { target: OTHER }]));
});

test("suppression par un admin : refus de la base transmis, demande mal formée refusée", async () => {
  rpcReply = () => "forbidden";
  const r = await post(adminDelete, { userId: OTHER });
  assert.deepEqual([r.status, await r.json()], [403, { error: "forbidden" }]);
  assert.equal((await post(adminDelete, {})).status, 400);
  assert.equal((await post(adminDelete, { userId: "x" })).status, 400);
  assert.deepEqual([rpcs.length, stripeCalls.length], [1, 0]);
});

test("suppression de son compte : un autre id dans la demande est ignoré", async () => {
  db.me = { id: ME, role: "student" };
  rpcReply = n => n === "my_storage_files" ? [] : null;
  assert.equal((await post(selfDelete, { userId: OTHER })).status, 200);
  assert.deepEqual(rpcs, ["account_deletion_block", "my_storage_files", "delete_my_account"].map(n => [n, undefined]));
});
