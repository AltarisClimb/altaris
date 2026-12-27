/* ALTARIS™ — suppression de son propre compte : étapes serveur et effacement sur l'appareil
   © 2026 ALTARIS™. All rights reserved. */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

/* toast() écrit dans le DOM, Session et Store dans localStorage : le minimum sous Node. */
globalThis.document = {
  createElement: () => ({ style: {}, remove(){} }),
  querySelector: () => ({ appendChild(){} })
};
const LS = new Map();
globalThis.localStorage = {
  getItem: k => LS.has(k) ? LS.get(k) : null, setItem: (k, v) => { LS.set(k, String(v)); },
  removeItem: k => { LS.delete(k); }, key: i => [...LS.keys()][i] ?? null, get length(){ return LS.size; }
};

const { deleteAccount, sortSubscriptions } = await import("../supabase/functions/_shared/account.js");
const { Session, Store, isLastAdmin } = await import("../src/data.js");
const { Remote } = await import("../src/remote.js");
const { resetStore } = await import("./_helpers.js");

/* ---------- étapes de l'Edge Function delete-account ---------- */
function fakes(o = {}){
  const log = [], files = (o.files || []).slice();
  return {
    log,
    deps: {
      byAdmin: !!o.byAdmin,
      loadProfile: async () => ({ stripe_customer_id: o.customer || null, subscription_status: o.status || null }),
      rpc: async (name) => {
        if (/deletion_block$/.test(name)) return o.block || null;
        if (/storage_files$/.test(name)) return files.slice(0, o.page || 1000);
        log.push(name); return null;
      },
      removeFiles: async (bucket, paths) => {
        if (o.storageError) throw new Error("storage");
        log.push("rm " + bucket + " " + paths.length);
        if (!o.stuck) paths.forEach(p => files.splice(files.findIndex(f => f.bucket === bucket && f.path === p), 1));
      },
      stripe: o.noStripe ? null : async (method, path) => {
        if (method !== "GET") log.push(method + " " + path);
        return { data: path.startsWith("subscriptions?") ? (o.subs || []) : path.startsWith("checkout/sessions?") ? (o.open || []) : [] };
      },
      setCanceled: async () => { log.push("canceled"); }
    }
  };
}

test("abonnements : se renouvelle, se termine, terminé", () => {
  assert.deepEqual(sortSubscriptions([{ id: "a", status: "active" }]), { renewing: ["a"], ending: [] });
  assert.deepEqual(sortSubscriptions([{ id: "a", status: "past_due" }]), { renewing: ["a"], ending: [] });
  assert.deepEqual(sortSubscriptions([{ id: "a", status: "active", cancel_at_period_end: true }]), { renewing: [], ending: ["a"] });
  assert.deepEqual(sortSubscriptions([{ id: "a", status: "active", cancel_at: 1800000000 }, { id: "b", status: "incomplete" }]), { renewing: [], ending: ["a", "b"] });
  assert.deepEqual(sortSubscriptions([{ id: "a", status: "canceled" }, { id: "b", status: "incomplete_expired" }]), { renewing: [], ending: [] });
});

test("sans abonnement : fichiers d'abord, compte ensuite", async () => {
  const f = fakes({ files: [{ bucket: "media", path: "u/a" }, { bucket: "pro-docs", path: "u/b" }, { bucket: "media", path: "u/c" }] });
  assert.deepEqual(await deleteAccount(f.deps), { status: 200, body: { deleted: true } });
  assert.deepEqual(f.log, ["rm media 2", "rm pro-docs 1", "delete_my_account"]);
});

test("beaucoup de fichiers : par lots, et page après page", async () => {
  const files = Array.from({ length: 250 }, (_, i) => ({ bucket: "media", path: "u/" + i }));
  const f = fakes({ files, page: 150 });
  assert.equal((await deleteAccount(f.deps)).status, 200);
  assert.deepEqual(f.log, ["rm media 100", "rm media 50", "rm media 100", "delete_my_account"]);
});

test("refus : rien n'est effacé", async () => {
  const files = [{ bucket: "media", path: "u/a" }];
  for (const [o, status, error] of [
    [{ block: "last_admin" }, 409, "last_admin"],
    [{ customer: "cus_1", status: "active", subs: [{ id: "s1", status: "active" }] }, 409, "subscription"],
    [{ customer: "cus_1", noStripe: true }, 503, "billing_unavailable"]
  ]){
    const f = fakes({ ...o, files });
    assert.deepEqual(await deleteAccount(f.deps), { status, body: { error } });
    assert.deepEqual(f.log, [], error);
  }
});

test("abonnement déjà résilié : terminé chez Stripe juste avant le compte", async () => {
  const f = fakes({ customer: "cus_1", status: "active", files: [{ bucket: "media", path: "u/a" }],
                    subs: [{ id: "s1", status: "active", cancel_at_period_end: true }] });
  assert.equal((await deleteAccount(f.deps)).status, 200);
  assert.deepEqual(f.log, ["rm media 1", "DELETE subscriptions/s1", "canceled", "delete_my_account"]);
});

test("statut périmé chez nous, page de paiement encore ouverte", async () => {
  const f = fakes({ customer: "cus_1", status: "active", subs: [], open: [{ id: "cs_1" }] });
  assert.equal((await deleteAccount(f.deps)).status, 200);
  assert.deepEqual(f.log, ["POST checkout/sessions/cs_1/expire", "canceled", "delete_my_account"]);
});

test("Storage en panne ou fichiers qui restent : le compte n'est pas supprimé", async () => {
  const files = [{ bucket: "media", path: "u/a" }];
  const down = fakes({ files, storageError: true });
  await assert.rejects(deleteAccount(down.deps));
  assert.deepEqual(down.log, []);
  const stuck = fakes({ files, stuck: true });
  assert.deepEqual(await deleteAccount(stuck.deps), { status: 500, body: { error: "files" } });
  assert.ok(!stuck.log.includes("delete_my_account"));
});

/* ---------- mêmes étapes, pour l'Edge Function admin-delete-user ---------- */
test("admin : fichiers effacés, abonnement en cours résilié, compte en dernier", async () => {
  const f = fakes({ byAdmin: true, customer: "cus_1", status: "active",
                    files: [{ bucket: "media", path: "u/a" }, { bucket: "pro-docs", path: "u/b" }],
                    subs: [{ id: "s1", status: "active" }, { id: "s2", status: "past_due" }, { id: "s3", status: "active", cancel_at_period_end: true }, { id: "s4", status: "canceled" }] });
  assert.deepEqual(await deleteAccount(f.deps), { status: 200, body: { deleted: true, canceled: 2 } });
  assert.deepEqual(f.log, ["rm media 1", "rm pro-docs 1", "DELETE subscriptions/s1", "DELETE subscriptions/s2", "DELETE subscriptions/s3", "canceled", "admin_delete_user"]);
});

test("admin : refus sans rien effacer ni résilier", async () => {
  for (const [o, status, error] of [
    [{ block: "forbidden" }, 403, "forbidden"], [{ block: "self" }, 403, "self"], [{ block: "not_found" }, 404, "not_found"],
    [{ noStripe: true }, 503, "billing_unavailable"]
  ]){
    const f = fakes({ byAdmin: true, customer: "cus_1", subs: [{ id: "s1", status: "active" }], files: [{ bucket: "media", path: "u/a" }], ...o });
    assert.deepEqual(await deleteAccount(f.deps), { status, body: { error } });
    assert.deepEqual(f.log, [], error);
  }
});

/* ---------- sur l'appareil ---------- */
const ME = "00000000-0000-0000-0000-0000000000c1", OTHER = "00000000-0000-0000-0000-0000000000c2";
const COACH = "00000000-0000-0000-0000-0000000000b1";
beforeEach(() => {
  LS.clear(); resetStore(); Remote.client = null; Store.db = null;
  Store.data.users = {
    [ME]:    { id: ME, name: "Etienne", role: "climber", status: "active", coachId: COACH, pin: "x" },
    [OTHER]: { id: OTHER, name: "Nils", role: "climber", status: "active", coachId: COACH },
    [COACH]: { id: COACH, name: "Coach", role: "coach", status: "active" }
  };
  Store.data.sessions = { a: { id: "a", userId: ME }, b: { id: "b", userId: OTHER } };
  Store.data.pain = { p: { id: "p", userId: ME } };
  Store.data.threads = { th: { id: "th", participants: [COACH, ME], messages: [{ from: ME, text: "x" }] } };
  Store.data.audit = { "2026-12": { id: "2026-12", entries: [{ actor: ME, actorName: "Etienne", action: "sign_in" }, { actor: OTHER, actorName: "Nils", action: "sign_in" }] } };
  Store.queue = [{ op: "set", col: "users", id: ME, doc: Store.data.users[ME] }, { op: "set", col: "sessions", id: "a", doc: Store.data.sessions.a },
                 { op: "set", col: "sessions", id: "b", doc: Store.data.sessions.b }, { op: "set", col: "threads", id: "th", doc: Store.data.threads.th }, { op: "set", col: "audit", id: "2026-12", doc: Store.data.audit["2026-12"] }];
  Session.user = Store.data.users[ME];
  LS.set("altaris.session", ME);
  LS.set("altaris.player." + ME, "{}"); LS.set("altaris.adopted.sessions." + ME, "1"); LS.set("altaris.exercises." + ME, "[]");
  LS.set("altaris.player." + OTHER, "{}"); LS.set("altaris.theme", "light");
});

test("mode local : plus rien de la personne sur l'appareil, le reste est intact", async () => {
  await Session.deleteAccount();
  assert.equal(Session.user, null);
  const all = JSON.stringify([Store.data, Store.queue, [...LS]]);
  assert.ok(!all.includes(ME) && !all.includes("Etienne"), "aucune trace");
  assert.ok(Store.data.sessions.b && Store.data.users[OTHER], "les autres comptes de l'appareil restent");
  assert.ok(LS.has("altaris.player." + OTHER) && LS.get("altaris.theme") === "light");
  assert.ok(Store.queue.some(q => q.col === "sessions" && q.id === "b"), "les écritures des autres attendent toujours");
});

test("mode local : le dernier admin est refusé, un admin suspendu ne compte pas", async () => {
  const admin = { id: "adm", name: "Admin", role: "admin", status: "active" };
  Store.data.users.adm = admin; Session.user = admin;
  assert.equal(isLastAdmin(admin), true);
  await assert.rejects(Session.deleteAccount(), { code: "last_admin" });
  assert.ok(Store.data.users.adm && Session.user);
  Store.data.users.adm2 = { id: "adm2", name: "B", role: "admin", status: "suspended" };
  assert.equal(isLastAdmin(admin), true);
  Store.data.users.adm2.status = "active";
  await Session.deleteAccount();
  assert.equal(Store.data.users.adm, undefined);
});

test("mode Supabase : un refus du serveur ne touche à rien", async () => {
  Remote.client = {};
  Remote.deleteMyAccount = async () => { throw Object.assign(new Error("subscription"), { code: "subscription" }); };
  await assert.rejects(Session.deleteAccount(), { code: "subscription" });
  assert.ok(Session.user && Store.data.sessions.a && LS.has("altaris.player." + ME));
});

test("mode Supabase : un coach supprimé ne laisse pas les fiches de ses grimpeurs", async () => {
  let out = 0;
  Remote.client = {}; Remote.deleteMyAccount = async () => {}; Remote.signOut = async () => { out++; };
  Session.user = Store.data.users[COACH]; LS.set("altaris.session", COACH);
  /* Nils s'est déjà connecté sur cet appareil : ses données propres à l'appareil restent. */
  Store.data.users[OTHER].profile = { lastActive: 1 };
  Store.data.pain = { n: { id: "n", userId: OTHER } };
  await Session.deleteAccount();
  assert.equal(out, 1, "jeton Supabase fermé");
  assert.deepEqual(Object.keys(Store.data.users), [OTHER]);
  assert.deepEqual(Object.keys(Store.data.pain), ["n"], "douleur jamais envoyée (pas de consentement) : gardée");
  assert.deepEqual(Store.data.sessions, {});
});

test("suppression par un admin : résiliations et refus remontent jusqu'à l'écran", async () => {
  let sent, reply = { data: { deleted: true, canceled: 1 }, error: null };
  Remote.client = { functions: { invoke: async (fn, o) => { sent = [fn, o.body]; return reply; } } };
  assert.equal(await Remote.deleteUser(OTHER), 1);
  assert.deepEqual(sent, ["admin-delete-user", { userId: OTHER }]);
  reply = { data: null, error: { context: { json: async () => ({ error: "billing_unavailable" }) } } };
  await assert.rejects(Remote.deleteUser(OTHER), { code: "billing_unavailable" });
});
