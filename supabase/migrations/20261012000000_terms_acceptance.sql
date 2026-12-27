-- Proof that the terms of use and sale were accepted at sign-up, and which minimum age
-- was declared. One row per user and version, dated by the server.
-- Nobody writes this table through the API: only the sign-up trigger does. The person
-- and the admins can read it. It goes away with the account (see README §7 about how
-- long this proof must be kept).

create table public.terms_acceptances (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  version      text not null check (version ~ '^[0-9A-Za-z._-]{1,32}$'),
  min_age      smallint check (min_age between 0 and 99),
  accepted_at  timestamptz not null default now(),
  primary key (user_id, version)
);

alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;

create policy terms_acceptances_read on public.terms_acceptances for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Same as 20261002000000, plus the acceptance. A missing or malformed version records
-- nothing but never blocks the account: dashboard invites and older clients send none.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  first_n text := regexp_replace(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), '\s+', ' ', 'g');
  last_n  text := upper(regexp_replace(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), '\s+', ' ', 'g'));
  ver     text := new.raw_user_meta_data ->> 'terms_version';
  age     text := new.raw_user_meta_data ->> 'min_age';
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email,
          case when first_n <> '' or last_n <> '' then btrim(first_n || ' ' || last_n)
               else coalesce(new.raw_user_meta_data ->> 'full_name', '') end);
  if ver ~ '^[0-9A-Za-z._-]{1,32}$' then
    insert into public.terms_acceptances (user_id, version, min_age)
    values (new.id, ver, case when age ~ '^[0-9]{1,2}$' then age::smallint end);
  end if;
  return new;
end $$;
