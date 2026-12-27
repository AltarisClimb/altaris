// Request handling shared by delete-account (the caller's own account) and
// admin-delete-user (someone else's). The steps themselves are in account.js.
// Secrets: STRIPE_SECRET_KEY (only if online payment is set up).
import { createClient } from "npm:@supabase/supabase-js@2";
import { deleteAccount } from "./account.js";
import { cors } from "./cors.js";
import { stripe } from "./stripe.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const deletionHandler = (byAdmin: boolean) => async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const caller = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false },
  });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "auth" }, 401);

  // The request can only name an account on the admin path; whether the caller is an
  // admin is checked first by the database (admin_deletion_block).
  const id = byAdmin ? (await req.json().catch(() => null))?.userId : user.id;
  if (typeof id !== "string" || !UUID.test(id)) return json({ error: "input" }, 400);

  try {
    const secret = Deno.env.get("STRIPE_SECRET_KEY");
    const r = await deleteAccount({
      byAdmin,
      // As the caller, so that auth.uid() is theirs in the database functions.
      rpc: async (name: string) => {
        const { data, error } = await caller.rpc(name, byAdmin ? { target: id } : undefined);
        if (error) throw error;
        return data;
      },
      loadProfile: async () => {
        const { data, error } = await admin.from("profiles")
          .select("stripe_customer_id, subscription_status").eq("id", id).single();
        if (error) throw error;
        return data;
      },
      removeFiles: async (bucket: string, paths: string[]) => {
        const { error } = await admin.storage.from(bucket).remove(paths);
        if (error) throw error;
      },
      stripe: secret ? (method: string, path: string) => stripe(secret, method, path) : null,
      setCanceled: async () => {
        const { error } = await admin.from("profiles").update({ subscription_status: "canceled" }).eq("id", id);
        if (error) throw error;
      },
    });
    return json(r.body, r.status);
  } catch (e) {
    console.error(byAdmin ? "admin-delete-user" : "delete-account", (e as Error)?.message ?? e);
    return json({ error: "failed" }, 500);
  }
};
