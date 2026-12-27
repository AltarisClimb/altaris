-- Consumer-law steps around the subscriptions (French code de la consommation):
--   subscription_orders  : what was ordered, on which terms, and whether the person expressly
--                          asked for the service to start before the 14 days end (L. 221-25)
--   subscription_notices : withdrawals (L. 221-21) and cancellations (L. 215-1-1)
-- Both are evidence. The server dates them, nobody edits them through the API, and they
-- outlive the account (user_id becomes null): how long to keep them is in README §7.

create table public.subscription_orders (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid references public.profiles (id) on delete set null,
  plan                   text not null check (plan in ('standard', 'premium')),
  period                 text not null check (period in ('month', 'year')),
  amount                 integer not null check (amount >= 0),          -- cents, per period
  currency               text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  terms_version          text check (terms_version ~ '^[0-9A-Za-z._-]{1,32}$'),
  -- true = express request to start now; false = starts after the 14 days;
  -- null = subscribed before this screen existed (nobody asked: nothing is owed on withdrawal).
  start_now              boolean,
  requested_at           timestamptz not null default now(),
  stripe_subscription_id text unique,
  concluded_at           timestamptz,                                   -- null = payment page not completed
  withdraw_until         date,                                          -- last day, Europe/Paris
  status                 text not null default 'pending',               -- Stripe's status, once concluded
  period_end             timestamptz,
  ends_at                timestamptz,                                   -- set once the end is scheduled or past
  confirmation_sent_at   timestamptz,
  reminder_for           date,                                          -- renewal deadline already announced
  reminder_sent_at       timestamptz,
  constraint concluded_with_deadline check ((concluded_at is null) = (withdraw_until is null))
);
create index subscription_orders_user on public.subscription_orders (user_id, requested_at desc);

create table public.subscription_notices (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.subscription_orders (id) on delete restrict,
  user_id        uuid references public.profiles (id) on delete set null,
  kind           text not null check (kind in ('withdrawal', 'cancellation')),
  name           text not null check (length(btrim(name)) between 1 and 200),
  email          text not null check (length(email) <= 254 and email ~ '^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$'),
  given_at       timestamptz not null default now(),
  -- Filled in by the Edge Functions once Stripe has followed.
  effective_at   timestamptz,
  refund_amount  integer check (refund_amount >= 0),
  refund_status  text not null default 'none' check (refund_status in ('none', 'due', 'done')),
  refund_ids     text[] not null default '{}',
  settled_at     timestamptz,
  last_error     text,
  ack_sent_at    timestamptz
);
create unique index subscription_notices_one_withdrawal on public.subscription_notices (order_id) where kind = 'withdrawal';
create index subscription_notices_order on public.subscription_notices (order_id, given_at desc);

alter table public.subscription_orders  enable row level security;
alter table public.subscription_notices enable row level security;
revoke all on public.subscription_orders, public.subscription_notices from anon, authenticated;
grant select on public.subscription_orders, public.subscription_notices to authenticated;

create policy "subscription_orders: own or admin" on public.subscription_orders for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy "subscription_notices: own or admin" on public.subscription_notices for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- What was agreed or declared never changes, not even through the service role.
create function public.guard_subscription_evidence() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'subscription_orders' then
    if (new.id, new.plan, new.period, new.amount, new.currency, new.terms_version, new.start_now, new.requested_at)
         is distinct from
       (old.id, old.plan, old.period, old.amount, old.currency, old.terms_version, old.start_now, old.requested_at)
       or (old.concluded_at is not null and
           (new.concluded_at, new.withdraw_until, new.stripe_subscription_id) is distinct from
           (old.concluded_at, old.withdraw_until, old.stripe_subscription_id)) then
      raise exception 'an order cannot be rewritten';
    end if;
  elsif (new.id, new.order_id, new.kind, new.name, new.email, new.given_at) is distinct from
        (old.id, old.order_id, old.kind, old.name, old.email, old.given_at) then
    raise exception 'a declaration cannot be rewritten';
  end if;
  if new.user_id is distinct from old.user_id and new.user_id is not null then
    raise exception 'a contract cannot change hands';
  end if;
  return new;
end $$;
create trigger subscription_orders_guard before update on public.subscription_orders
  for each row execute function public.guard_subscription_evidence();
create trigger subscription_notices_guard before update on public.subscription_notices
  for each row execute function public.guard_subscription_evidence();

-- The only way to withdraw or cancel. The declaration is recorded and dated here, before
-- anything is asked of Stripe or of the mail provider: it counts even if they are down.
-- Declaring twice gives back the first declaration.
create function public.give_notice(p_order uuid, p_kind text, p_name text, p_email text)
returns public.subscription_notices
language plpgsql security definer set search_path = '' as $$
declare
  o public.subscription_orders;
  n public.subscription_notices;
begin
  select * into o from public.subscription_orders
    where id = p_order and user_id = auth.uid() for update;
  if o.id is null or o.concluded_at is null then raise exception 'no such contract'; end if;

  select * into n from public.subscription_notices where order_id = o.id and kind = 'withdrawal';
  if n.id is not null then
    if p_kind = 'withdrawal' then return n; end if;
    raise exception 'already withdrawn';
  end if;

  if p_kind = 'withdrawal' then
    if (now() at time zone 'Europe/Paris')::date > o.withdraw_until then
      raise exception 'withdrawal period over';
    end if;
  elsif p_kind = 'cancellation' then
    -- Still being handled, or already leading to an end date: same declaration.
    select * into n from public.subscription_notices
      where order_id = o.id and kind = 'cancellation' and (settled_at is null or o.ends_at is not null)
      order by given_at desc limit 1;
    if n.id is not null then return n; end if;
    if o.status in ('canceled', 'incomplete_expired') then raise exception 'contract already over'; end if;
  else
    raise exception 'unknown kind of notice';
  end if;

  insert into public.subscription_notices (order_id, user_id, kind, name, email)
    values (o.id, o.user_id, p_kind, btrim(p_name), btrim(p_email)) returning * into n;
  return n;
end $$;
revoke execute on function public.give_notice(uuid, text, text, text) from public, anon;
grant execute on function public.give_notice(uuid, text, text, text) to authenticated;
