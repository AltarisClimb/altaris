// Steps of the delete-account function. Plain JS with its dependencies passed in,
// so Node's test runner covers the order and the refusals (tests/account.test.js).

const OVER = ["canceled", "incomplete_expired"];

/**
 * Sorts a customer's subscriptions: `renewing` = at least one will charge again (the
 * person must cancel it first); `ending` = ids already cancelled but still running
 * until their end date, or never paid. Those can be ended with the account.
 */
export function sortSubscriptions(subs) {
  const live = (subs || []).filter((s) => !OVER.includes(s.status));
  const ends = (s) => s.cancel_at_period_end || !!s.cancel_at || s.status === "incomplete";
  return { renewing: live.some((s) => !ends(s)), ending: live.filter(ends).map((s) => s.id) };
}

const refuse = (error, status = 409) => ({ status, body: { error } });

/**
 * Deletes the caller's account. Every refusal comes before anything is erased, and the
 * account itself goes last: if a step fails, the person can sign in and try again.
 *   rpc(name)          : calls a database function as the caller (throws on error)
 *   removeFiles(b, p)  : deletes files of a bucket through the Storage API (throws on error)
 *   stripe(m, path)    : Stripe API call, or null when online payment isn't set up
 *   setCanceled()      : writes subscription_status = 'canceled' on the profile
 *   profile            : { stripe_customer_id, subscription_status }
 */
export async function deleteAccount({ rpc, removeFiles, stripe, setCanceled, profile }) {
  if (await rpc("account_deletion_block") === "last_admin") return refuse("last_admin");

  // Stripe is the reference here, not our copy of the status: a missed webhook must
  // neither leave a subscription running nor block someone who has cancelled.
  const customer = profile.stripe_customer_id;
  let ending = [];
  if (customer) {
    if (!stripe) return refuse("billing_unavailable", 503);
    const q = "?customer=" + encodeURIComponent(customer) + "&limit=100";
    // A payment page still open in another tab could start a subscription afterwards.
    const open = await stripe("GET", "checkout/sessions" + q + "&status=open");
    for (const s of open.data) await stripe("POST", "checkout/sessions/" + s.id + "/expire");
    const subs = sortSubscriptions((await stripe("GET", "subscriptions" + q + "&status=all")).data);
    if (subs.renewing) return refuse("subscription");
    ending = subs.ending;
  }

  // The list comes back in pages; each round must make progress.
  let files = await rpc("my_storage_files");
  while (files.length) {
    for (const bucket of new Set(files.map((f) => f.bucket))) {
      const paths = files.filter((f) => f.bucket === bucket).map((f) => f.path);
      for (let i = 0; i < paths.length; i += 100) await removeFiles(bucket, paths.slice(i, i + 100));
    }
    const left = await rpc("my_storage_files");
    if (left.length >= files.length) return refuse("files", 500);
    files = left;
  }

  for (const id of ending) await stripe("DELETE", "subscriptions/" + id);
  if (customer && profile.subscription_status) await setCanceled();
  await rpc("delete_my_account");
  return { status: 200, body: { deleted: true } };
}
