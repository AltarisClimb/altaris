-- An admin deleting an account goes through the same steps as someone deleting their
-- own (20261013000000): files removed through the Storage API, subscription settled with
-- Stripe, account last. The Edge Function "admin-delete-user" does it; admin_delete_user()
-- repeats the checks, so calling it directly can't leave files or a subscription behind.
--
-- One difference: a subscription that would renew does not block an admin, the Edge
-- Function cancels it (the admin can't open the person's billing portal, and an erasure
-- request must not wait for it).

-- Files tied to an account: everything in their own folder (clips, voice notes received,
-- coach documents), plus the voice notes they recorded for their climbers. Exercise demos
-- belong to the library and stay. Only for the person themselves and admins.
-- The one list of buckets holding personal files: a new one is added here.
create function public.account_storage_files(target uuid) returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select o.bucket_id, o.name from storage.objects o
   where o.bucket_id in ('media', 'pro-docs')
     and (public.media_athlete(o.name) = target or o.owner = target)
     and (target = auth.uid() or public.is_admin())
$$;

create or replace function public.my_storage_files() returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select f.bucket, f.path from public.account_storage_files(auth.uid()) f
$$;

-- Why the caller can't delete this account, or null: forbidden (not an admin),
-- self (an admin's own account goes through delete_my_account), not_found.
create function public.admin_deletion_block(target uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not public.is_admin() then 'forbidden'
    when target = auth.uid() then 'self'
    when not exists (select 1 from public.profiles p where p.id = target) then 'not_found'
  end
$$;

create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare why text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can delete an account';
  end if;
  -- Two admins deleting each other: the second waits, then is no longer an admin.
  perform 1 from public.profiles where role = 'admin' order by id for update;
  why := public.admin_deletion_block(target);
  if why is null and exists (
    select 1 from public.profiles p where p.id = target
       and p.subscription_status not in ('canceled', 'incomplete_expired')) then
    why := 'subscription';
  end if;
  if why is null and exists (select 1 from public.account_storage_files(target)) then
    why := 'files';
  end if;
  if why is not null then
    raise exception 'this account cannot be deleted: %', why using hint = why;
  end if;
  delete from auth.users where id = target;
  if not found then
    raise exception 'account not found';
  end if;
end $$;

revoke execute on function public.account_storage_files(uuid) from public, anon;
revoke execute on function public.admin_deletion_block(uuid) from public, anon;
grant execute on function public.account_storage_files(uuid) to authenticated;
grant execute on function public.admin_deletion_block(uuid) to authenticated;
