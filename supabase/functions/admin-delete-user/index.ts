// POST /functions/v1/admin-delete-user  { userId }  → { deleted: true, canceled } or { error }
// An admin deletes someone else's account, with the same steps as delete-account. A
// running subscription doesn't block it: it is cancelled at once, without a refund, and
// `canceled` says how many were. Refused with "self" for the admin's own account.
import { deletionHandler } from "../_shared/deletion.ts";

Deno.serve(deletionHandler(true));
