-- Anyone can permanently delete their own account (GDPR art. 17). Same cascade as
-- admin_delete_user(): profile, sessions, tests, pain log, messages, assignments,
-- devices, calendar token. Exercises they authored stay, without an author; the
-- climbers of a deleted coach become unpaired.
--
-- The app never calls delete_my_account() itself: the Edge Function "delete-account"
-- does, after checking the subscription with Stripe and removing the person's files
-- through the Storage API (deleting rows of storage.objects would leave the files).
-- The function repeats every check, so calling it directly can't skip a step.

-- Why the caller's account can't be deleted right now, or null:
--   last_admin   : nobody else could manage the accounts (a suspended admin doesn't count)
--   subscription : a Stripe subscription is still running
create function public.account_deletion_block() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p.role = 'admin' and not exists (
      select 1 from public.profiles o where o.role = 'admin' and o.status = 'active' and o.id <> p.id)
      then 'last_admin'
    when p.subscription_status is not null
     and p.subscription_status not in ('canceled', 'incomplete_expired')
      then 'subscription'
  end
  from public.profiles p where p.id = auth.uid()
$$;

-- The caller's files: everything in their own folder (clips, voice notes received,
-- coach documents), plus the voice notes they recorded for their climbers.
-- Exercise demos belong to the library and stay, like the exercises.
create function public.my_storage_files() returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select o.bucket_id, o.name from storage.objects o
   where o.bucket_id in ('media', 'pro-docs')
     and (public.media_athlete(o.name) = auth.uid() or o.owner = auth.uid())
$$;

-- No argument on purpose: the only account it can delete is the caller's.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := auth.uid();
  why text;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  -- Two admins leaving at the same moment: the second waits, then sees it is the last one.
  perform 1 from public.profiles where role = 'admin' order by id for update;
  why := public.account_deletion_block();
  if why is null and exists (select 1 from public.my_storage_files()) then
    why := 'files';
  end if;
  if why is not null then
    raise exception 'this account cannot be deleted yet: %', why using hint = why;
  end if;

  -- The cascade updates other rows (climbers lose their coach, a booked call is freed).
  -- The guard triggers would refuse those to a non-admin, so the rest of this
  -- transaction runs like the service role: auth.uid() is null.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  delete from auth.users where id = me;
  if not found then
    raise exception 'account not found';
  end if;
end $$;

revoke execute on function public.account_deletion_block() from public, anon;
revoke execute on function public.my_storage_files() from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.account_deletion_block() to authenticated;
grant execute on function public.my_storage_files() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
