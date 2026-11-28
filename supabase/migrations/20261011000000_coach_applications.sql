-- Becoming a coach: a climber (student) applies with two documents, an admin decides.
--   coach_applications : one row per application. The applicant creates it (pending);
--                        only decide_coach_application() (admins) accepts or refuses it,
--                        and accepting is what turns the profile into a teacher.
--   pro-docs           : private Storage bucket, one folder per applicant
--                        ("<user uuid>/<file>"), holding the professional card and the
--                        insurance certificate. The app burns a watermark into every
--                        file before upload (images only: PDFs are rendered to images).
--                        Readable by the applicant and admins only; files are kept after
--                        the decision (proof of the check); only an admin deletes them.

create table public.coach_applications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  card_path       text not null,
  insurance_path  text not null,
  message         text check (char_length(message) <= 1000),   -- from the applicant
  reason          text check (char_length(reason) <= 1000),    -- from the admin, on refusal
  decided_by      uuid references public.profiles (id) on delete set null,
  decided_at      timestamptz,
  created_at      timestamptz not null default now(),
  check (card_path <> insurance_path)
);
-- At most one application waiting per person; a refused applicant may apply again.
create unique index coach_applications_one_pending on public.coach_applications (user_id) where status = 'pending';
create index coach_applications_status_idx on public.coach_applications (status);

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pro-docs', 'pro-docs', false, 10485760, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- The file was uploaded by this person into their own folder of pro-docs.
create function public.pro_doc_mine(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.media_athlete(path) = auth.uid()
     and exists (select 1 from storage.objects o where o.bucket_id = 'pro-docs' and o.name = path)
$$;

create policy "pro-docs: applicant or admin reads" on storage.objects for select to authenticated
  using (bucket_id = 'pro-docs' and (public.media_athlete(name) = auth.uid() or public.is_admin()));
create policy "pro-docs: climber uploads to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'pro-docs' and public.media_athlete(name) = auth.uid() and public.my_role() = 'student');
create policy "pro-docs: admin deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'pro-docs' and public.is_admin());

-- ---------- RLS ----------
alter table public.coach_applications enable row level security;

create policy "coach_applications: climber applies" on public.coach_applications for insert to authenticated
  with check (
    user_id = auth.uid() and public.my_role() = 'student'
    and status = 'pending' and reason is null and decided_by is null and decided_at is null
    and public.pro_doc_mine(card_path) and public.pro_doc_mine(insurance_path)
  );
create policy "coach_applications: own or admin" on public.coach_applications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- No update or delete policy: decisions go through decide_coach_application(), and
-- applications disappear with the account (cascade).

-- ---------- Decision ----------
create function public.decide_coach_application(app uuid, approve boolean, why text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.coach_applications;
begin
  if not public.is_admin() then
    raise exception 'only an admin can decide on a coach application';
  end if;
  select * into a from public.coach_applications where id = app for update;
  if not found then
    raise exception 'application not found';
  end if;
  if a.status <> 'pending' then
    raise exception 'application already decided';
  end if;
  update public.coach_applications
     set status = case when approve then 'approved' else 'rejected' end,
         reason = case when approve then null else nullif(btrim(why), '') end,
         decided_by = auth.uid(), decided_at = now()
   where id = app;
  -- A coach has no coach of their own and no trial (guard_profile, plan_of).
  if approve then
    update public.profiles set role = 'teacher', teacher_id = null, trial_ends_at = null
     where id = a.user_id and role = 'student';
  end if;
end $$;

revoke execute on function public.decide_coach_application(uuid, boolean, text) from public, anon;
grant execute on function public.decide_coach_application(uuid, boolean, text) to authenticated;
revoke all on public.coach_applications from anon;
