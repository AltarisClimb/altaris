// POST /functions/v1/delete-account  → { deleted: true } or { error }
// Deletes the signed-in person's own account: files in Storage, then the auth user
// (the database cascades). Refused with "subscription" while a Stripe subscription
// would renew, and with "last_admin" for the only admin left.
// The account is always the caller's: nothing in the request can name another one.
import { deletionHandler } from "../_shared/deletion.ts";

Deno.serve(deletionHandler(false));
