// Steps of the delete-account and admin-delete-user functions. Plain JS with its
// dependencies passed in, so Node's test runner covers the order and the refusals
// (tests/account.test.js).

const OVER = ["canceled", "incomplete_expired"];

/**
 * Sorts a customer's subscriptions, by id: `renewing` = will charge again; `ending` =
 * already cancelled but still running until their end date, or never paid.
 */
export function sortSubscriptions(subs) {
  const live = (subs || []).filter((s) => !OVER.includes(s.status));
  const ends = (s) => !!(s.cancel_at_period_end || s.cancel_at || s.status === "incomplete");
  return { renewing: live.filter((s) => !ends(s)).map((s) => s.id), ending: live.filter(ends).map((s) => s.id) };
}

// Database functions of each path.
const SELF = { block: "account_deletion_block", files: "my_storage_files", erase: "delete_my_account" };
const ADMIN = { block: "admin_deletion_block", files: "account_storage_files", erase: "admin_delete_user" };
const STATUS = { forbidden: 403, self: 403, not_found: 404 };

const refuse = (error, status = 409) => ({ status, body: { error } });

/**
 * Deletes an account. Every refusal comes before anything is erased, and the account
 * itself goes last: if a step fails, it is still there and the deletion can be retried.
 *   byAdmin            : an admin deletes someone else. A subscription that would renew is
 *                        then cancelled at once; the person themselves must cancel it first.
 *   rpc(name)          : calls a database function as the caller (throws on error)
 *   removeFiles(b, p)  : deletes files of a bucket through the Storage API (throws on error)
 *   stripe(m, path)    : Stripe API call, or null when online payment isn't set up
 *   setCanceled()      : writes subscription_status = 'canceled' on the profile
 *   loadProfile()      : { stripe_customer_id, subscription_status }, read once allowed
 */
export async function deleteAccount({ rpc, removeFiles, stripe, setCanceled, loadProfile, byAdmin = false }) {
  const db = byAdmin ? ADMIN : SELF;
  const why = await rpc(db.block);
  if (why && why !== "subscription") return refuse(why, STATUS[why]);

  // Stripe is the reference here, not our copy of the status: a missed webhook must
  // neither leave a subscription running nor block someone who has cancelled.
  const profile = await loadProfile();
  const customer = profile.stripe_customer_id;
  let toCancel = [], renewing = 0;
  if (customer) {
    if (!stripe) return refuse("billing_unavailable", 503);
    const q = "?customer=" + encodeURIComponent(customer) + "&limit=100";
    // A payment page still open in another tab could start a subscription afterwards.
    const open = await stripe("GET", "checkout/sessions" + q + "&status=open");
    for (const s of open.data) await stripe("POST", "checkout/sessions/" + s.id + "/expire");
    const subs = sortSubscriptions((await stripe("GET", "subscriptions" + q + "&status=all")).data);
    renewing = subs.renewing.length;
    if (renewing && !byAdmin) return refuse("subscription");
    toCancel = [...subs.renewing, ...subs.ending];
  }

  // The list comes back in pages; each round must make progress.
  let files = await rpc(db.files);
  while (files.length) {
    for (const bucket of new Set(files.map((f) => f.bucket))) {
      const paths = files.filter((f) => f.bucket === bucket).map((f) => f.path);
      for (let i = 0; i < paths.length; i += 100) await removeFiles(bucket, paths.slice(i, i + 100));
    }
    const left = await rpc(db.files);
    if (left.length >= files.length) return refuse("files", 500);
    files = left;
  }

  for (const id of toCancel) await stripe("DELETE", "subscriptions/" + id);
  if (customer && profile.subscription_status) await setCanceled();
  await rpc(db.erase);
  return { status: 200, body: byAdmin ? { deleted: true, canceled: renewing } : { deleted: true } };
}
