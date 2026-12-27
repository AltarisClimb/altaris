// POST /functions/v1/delete-account  → { deleted: true } or { error }
// Deletes the signed-in person's own account: files in Storage, then the auth user
// (the database cascades). Refused with "subscription" while a Stripe subscription
// would renew, and with "last_admin" for the only admin left.
// The account is always the caller's: nothing in the request can name another one.
// Secrets: STRIPE_SECRET_KEY (only if online payment is set up).
import { createClient } from "npm:@supabase/supabase-js@2";
import { deleteAccount } from "../_shared/account.js";
import { stripe } from "../_shared/stripe.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
// Not imported from push.ts, which needs the notification keys to load.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const caller = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "auth" }, 401);

  try {
    const { data: profile, error } = await admin.from("profiles")
      .select("stripe_customer_id, subscription_status").eq("id", user.id).single();
    if (error) throw error;
    const secret = Deno.env.get("STRIPE_SECRET_KEY");
    const r = await deleteAccount({
      profile,
      // As the caller, so that auth.uid() is theirs in the database functions.
      rpc: async (name: string) => {
        const { data, error } = await caller.rpc(name);
        if (error) throw error;
        return data;
      },
      removeFiles: async (bucket: string, paths: string[]) => {
        const { error } = await admin.storage.from(bucket).remove(paths);
        if (error) throw error;
      },
      stripe: secret ? (method: string, path: string) => stripe(secret, method, path) : null,
      setCanceled: async () => {
        const { error } = await admin.from("profiles").update({ subscription_status: "canceled" }).eq("id", user.id);
        if (error) throw error;
      },
    });
    return json(r.body, r.status);
  } catch (e) {
    console.error("delete-account", (e as Error)?.message ?? e);
    return json({ error: "failed" }, 500);
  }
});
