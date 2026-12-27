\set QUIET on
\pset tuples_only on
\pset format unaligned

create schema t;
grant usage on schema t to authenticated, anon;
create function t.ok(name text, cond boolean) returns text language sql as $$
  select case when cond then 'PASS ' else 'FAIL ' end || name $$;
create function t.err(name text, stmt text) returns text language plpgsql as $$
begin execute stmt; return 'FAIL ' || name || ' (no error)';
exception when others then return 'PASS ' || name || '  [' || sqlerrm || ']'; end $$;
create function t.rows(stmt text) returns int language plpgsql as $$
declare n int; begin execute stmt; get diagnostics n = row_count; return n; end $$;
create function t.as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false) $$;
grant execute on all functions in schema t to authenticated, anon;

-- ids
\set A  '''00000000-0000-0000-0000-00000000000a'''
\set T1 '''00000000-0000-0000-0000-0000000000b1'''
\set T2 '''00000000-0000-0000-0000-0000000000b2'''
\set S1 '''00000000-0000-0000-0000-0000000000c1'''
\set S2 '''00000000-0000-0000-0000-0000000000c2'''

-- fixtures, as postgres (auth.uid() null => guard allows bootstrap)
insert into auth.users (id, email, raw_user_meta_data) values
 (:A,  'admin@x', '{"full_name":"Admin","role":"admin"}'),
 (:T1, 't1@x', '{}'), (:T2, 't2@x', '{}'),
 (:S1, 's1@x', '{}'), (:S2, 's2@x', '{}');
select t.ok('signup trigger creates profiles, all as student (metadata role ignored)',
  (select count(*) from profiles where role = 'student') = 5);
update profiles set role = 'admin'   where id = :A;
update profiles set role = 'teacher' where id in (:T1, :T2);
update profiles set teacher_id = :T1 where id = :S1;
update profiles set teacher_id = :T2 where id = :S2;
-- Plans: S1 is an expired trial (free + assigned exercises only), S2 is premium (messaging).
update profiles set plan = 'trial', trial_ends_at = now() - interval '1 day' where id = :S1;
update profiles set plan = 'premium' where id = :S2;
update exercises set visibility = 'free' where slug = 'fd03';

-- ================= student S1
select t.as(:S1); set role authenticated;
select t.ok('S1 sees own profile + own teacher only', (select count(*) from profiles) = 2
  and exists (select 1 from profiles where id = :T1));
select t.ok('S1 sees only free exercise (nothing assigned yet)', (select count(*) from exercises) = 1);
select t.err('S1 cannot promote self', 'update profiles set role = ''admin'' where id = ' || quote_literal(:S1));
select t.err('S1 cannot change teacher', 'update profiles set teacher_id = ' || quote_literal(:T2) || ' where id = ' || quote_literal(:S1));
select t.ok('S1 can edit own name', t.rows('update profiles set full_name = ''Sam'' where id = ' || quote_literal(:S1)) = 1);
select t.err('S1 cannot create exercise', 'insert into exercises (author_id, title) values (' || quote_literal(:S1) || ', ''{}'')');
select t.err('S1 cannot self-assign', 'insert into assignments (exercise_id, student_id) select id, ' || quote_literal(:S1) || ' from exercises limit 1');
reset role;

-- ================= teacher T1
select t.as(:T1); set role authenticated;
select t.ok('T1 sees self + S1 only', (select count(*) from profiles) = 2
  and exists (select 1 from profiles where id = :S1) and not exists (select 1 from profiles where id = :S2));
select t.ok('T1 sees whole library (116)', (select count(*) from exercises) = 116);
insert into exercises (author_id, visibility, title) values (:T1, 'library', '{"fr":"T1 new"}');
select t.ok('T1 added an exercise to the library', exists (select 1 from exercises where title->>'fr' = 'T1 new'));
select t.err('private visibility no longer exists', 'insert into exercises (author_id, visibility, title) values (' || quote_literal(:T1) || ', ''private'', ''{}'')');
select t.err('T1 cannot publish free content', 'insert into exercises (author_id, visibility, title) values (' || quote_literal(:T1) || ', ''free'', ''{}'')');
select t.err('T1 cannot author as someone else', 'insert into exercises (author_id, title) values (' || quote_literal(:T2) || ', ''{}'')');
select t.ok('T1 cannot flip own exercise to free', t.err('x', 'update exercises set visibility = ''free'' where title->>''fr'' = ''T1 new''') like 'PASS%');
insert into assignments (exercise_id, student_id, assigned_by)
  select id, :S1, :T1 from exercises where title->>'fr' = 'T1 new';
select t.ok('T1 assigned exercise to S1', (select count(*) from assignments) = 1);
select t.err('T1 cannot assign to S2 (not theirs)', 'insert into assignments (exercise_id, student_id, assigned_by) select id, ' || quote_literal(:S2) || ', ' || quote_literal(:T1) || ' from exercises where slug = ''fd02''');
select t.ok('T1 cannot edit library exercise it did not author', t.rows('update exercises set level = ''x'' where slug = ''fd02''') = 0);
select t.ok('T1 cannot grab S2 (not theirs)', t.rows('update profiles set teacher_id = ' || quote_literal(:T1) || ' where id = ' || quote_literal(:S2)) = 0);
select t.ok('T1 cannot unpair own student S1', t.rows('update profiles set teacher_id = null where id = ' || quote_literal(:S1)) = 0);
reset role;

-- ================= student S1 again
select t.as(:S1); set role authenticated;
select t.ok('S1 now sees free + assigned exercise', (select count(*) from exercises) = 2);
select t.ok('S1 sees own assignment', (select count(*) from assignments) = 1);
select t.ok('S1 cannot delete assignment', t.rows('delete from assignments') = 0);
reset role;

-- ================= teacher T2
select t.as(:T2); set role authenticated;
select t.ok('T2 sees T1 library exercise', exists (select 1 from exercises where title->>'fr' = 'T1 new'));
select t.ok('T2 cannot see T1 assignments', (select count(*) from assignments) = 0);
select t.ok('T2 cannot delete T1 exercise', t.rows('delete from exercises where author_id = ' || quote_literal(:T1)) = 0);
reset role;

-- ================= admin
select t.as(:A); set role authenticated;
select t.ok('admin sees all profiles', (select count(*) from profiles) = 5);
select t.ok('admin sees all 117 exercises', (select count(*) from exercises) = 117);
select t.ok('admin re-pairs S2 to T1', t.rows('update profiles set teacher_id = ' || quote_literal(:T1) || ' where id = ' || quote_literal(:S2)) = 1);
select t.err('pairing to a non-teacher is rejected', 'update profiles set teacher_id = ' || quote_literal(:S1) || ' where id = ' || quote_literal(:S2));
select t.err('a teacher cannot have a teacher', 'update profiles set teacher_id = ' || quote_literal(:T1) || ' where id = ' || quote_literal(:T2));
select t.ok('admin can publish free content', t.rows('update exercises set visibility = ''free'' where slug = ''fd02''') = 1);
select t.ok('admin suspends T2', t.rows('update profiles set status = ''suspended'' where id = ' || quote_literal(:T2)) = 1);
reset role;

-- ================= after re-pairing / suspension
select t.as(:T1); set role authenticated;
select t.ok('T1 now sees S2 too', (select count(*) from profiles) = 3);
reset role;
select t.as(:T2); set role authenticated;
select t.ok('suspended T2 loses library access (free only)', (select count(*) from exercises) = 2);
reset role;

-- ================= admin as coach
select t.as(:A); set role authenticated;
select t.ok('a student can be paired to an admin', t.rows('update profiles set teacher_id = ' || quote_literal(:A) || ' where id = ' || quote_literal(:S1)) = 1);
reset role;
select t.as(:S1); set role authenticated;
select t.ok('S1 sees own profile + admin coach', (select count(*) from profiles) = 2);
reset role;

-- ================= athlete documents (training sessions)
-- At this point S1's coach is A (admin), S2's coach is T1, T2 is suspended.
select t.as(:T1); set role authenticated;
select t.ok('T1 plans a session for own student S2', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-1'', ' || quote_literal(:S2) || ', ''{"title":"Force"}'')') = 1);
select t.err('T1 cannot plan for S1 (not theirs)', 'insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-2'', ' || quote_literal(:S1) || ', ''{}'')');
select t.err('unknown collection is rejected', 'insert into athlete_docs (col, id, athlete_id, data) values (''threads'', ''x-1'', ' || quote_literal(:S2) || ', ''{}'')');
select t.ok('updated_by is stamped with the writer', (select updated_by from athlete_docs where id = 's-1') = :T1);
reset role;
select t.as(:S2); set role authenticated;
select t.ok('S2 sees the session planned for them', (select count(*) from athlete_docs) = 1);
select t.ok('S2 validates it', t.rows('update athlete_docs set data = data || ''{"status":"done"}'' where id = ''s-1''') = 1);
select t.err('S2 cannot hand it to S1', 'update athlete_docs set athlete_id = ' || quote_literal(:S1) || ' where id = ''s-1''');
reset role;
select t.as(:S1); set role authenticated;
select t.ok('S1 does not see S2 sessions', (select count(*) from athlete_docs) = 0);
reset role;
select t.as(:T2); set role authenticated;
select t.ok('suspended T2 sees no sessions', (select count(*) from athlete_docs) = 0);
reset role;
select t.as(:A); set role authenticated;
select t.ok('admin sees every session', (select count(*) from athlete_docs) = 1);
select t.ok('admin can delete a session', t.rows('delete from athlete_docs where id = ''s-1''') = 1);
reset role;

-- ================= messages
-- Still: S1's coach is A (admin), S2's coach is T1, T2 is suspended.
select t.as(:S2); set role authenticated;
select t.ok('S2 writes to their coach', t.rows('insert into messages (athlete_id, body) values (' || quote_literal(:S2) || ', ''Bonjour coach'')') = 1);
select t.ok('sender is stamped by the server', (select sender_id from messages where body = 'Bonjour coach') = :S2);
select t.err('S2 cannot post in S1 conversation', 'insert into messages (athlete_id, body) values (' || quote_literal(:S1) || ', ''x'')');
select t.ok('S2 posts with a forged sender_id', t.rows('insert into messages (athlete_id, sender_id, body) values (' || quote_literal(:S2) || ', ' || quote_literal(:T1) || ', ''spoof'')') = 1);
select t.ok('  … and the stored sender is S2, not the coach', (select sender_id from messages where body = 'spoof') = :S2);
select t.err('empty message rejected', 'insert into messages (athlete_id, body) values (' || quote_literal(:S2) || ', '''')');
select t.ok('S2 cannot edit a message', t.rows('update messages set body = ''edited''') = 0);
select t.ok('S2 cannot delete a message', t.rows('delete from messages') = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('T1 reads S2 conversation', (select count(*) from messages where athlete_id = :S2) = 2);
select t.ok('T1 replies', t.rows('insert into messages (athlete_id, body) values (' || quote_literal(:S2) || ', ''Salut'')') = 1);
select t.ok('T1 marks S2 conversation read', t.rows('insert into message_reads (athlete_id, user_id, last_read_at) values (' || quote_literal(:S2) || ', ' || quote_literal(:T1) || ', now())') = 1);
select t.err('T1 cannot mark read for someone else', 'insert into message_reads (athlete_id, user_id, last_read_at) values (' || quote_literal(:S2) || ', ' || quote_literal(:S2) || ', now())');
reset role;
select t.as(:S1); set role authenticated;
select t.ok('S1 sees nothing of S2 conversation', (select count(*) from messages) = 0);
select t.ok('S1 does not see T1 read markers', (select count(*) from message_reads) = 0);
reset role;
select t.as(:T2); set role authenticated;
select t.ok('suspended T2 sees no messages', (select count(*) from messages) = 0);
reset role;

-- ================= health data (GDPR art. 9 consent)
-- Still: S1's coach is A (admin), S2's coach is T1.
select t.as(:S2); set role authenticated;
select t.err('no consent: S2 cannot log pain', 'insert into athlete_docs (col, id, athlete_id, data) values (''pain'', ''p-1'', ' || quote_literal(:S2) || ', ''{"eva":3}'')');
select t.ok('S2 gives consent', t.rows('update profiles set health_consent_at = now(), health_consent_version = ''v1'' where id = ' || quote_literal(:S2)) = 1);
select t.ok('with consent: S2 logs pain', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''pain'', ''p-1'', ' || quote_literal(:S2) || ', ''{"eva":3}'')') = 1);
select t.ok('with consent: S2 saves an assessment', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''assessments'', ''a-1'', ' || quote_literal(:S2) || ', ''{}'')') = 1);
select t.ok('S2 still has a session doc for later', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-9'', ' || quote_literal(:S2) || ', ''{}'')') = 1);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('T1 sees S2 pain log', (select count(*) from athlete_docs where col = 'pain' and athlete_id = :S2) = 1);
select t.ok('T1 cannot consent for S2 (row not writable)', t.rows('update profiles set health_consent_at = null where id = ' || quote_literal(:S2)) = 0);
reset role;
select t.as(:A); set role authenticated;
select t.err('admin cannot consent for S1', 'update profiles set health_consent_at = now() where id = ' || quote_literal(:S1));
select t.err('admin cannot write S1 health data without S1 consent', 'insert into athlete_docs (col, id, athlete_id, data) values (''pain'', ''p-2'', ' || quote_literal(:S1) || ', ''{}'')');
reset role;
select t.as(:S2); set role authenticated;
select t.ok('S2 withdraws consent', t.rows('update profiles set health_consent_at = null where id = ' || quote_literal(:S2)) = 1);
reset role;
select t.ok('withdrawal erased S2 health data', (select count(*) from athlete_docs where athlete_id = :S2 and col in ('pain', 'assessments')) = 0);
select t.ok('withdrawal kept S2 sessions', (select count(*) from athlete_docs where athlete_id = :S2 and col = 'sessions') = 1);

-- ================= notifications & calendar feed
select t.as(:S2); set role authenticated;
select t.ok('S2 registers a device', t.rows('insert into push_subscriptions (endpoint, p256dh, auth) values (''https://push.example/s2'', ''k'', ''a'')') = 1);
select t.ok('device is stamped with S2', (select user_id from push_subscriptions where endpoint = 'https://push.example/s2') = :S2);
select t.err('S2 cannot register a device for T1', 'insert into push_subscriptions (endpoint, user_id, p256dh, auth) values (''https://push.example/x'', ' || quote_literal(:T1) || ', ''k'', ''a'')');
select t.ok('S2 gets a calendar token', t.rows('insert into calendar_tokens default values') = 1);
select t.ok('token is long and random', (select length(token) from calendar_tokens) = 64);
select t.ok('S2 sets own time zone', t.rows('update profiles set timezone = ''Europe/Paris'' where id = ' || quote_literal(:S2)) = 1);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('T1 cannot see S2 devices', (select count(*) from push_subscriptions) = 0);
select t.ok('T1 cannot see S2 calendar token', (select count(*) from calendar_tokens) = 0);
select t.ok('T1 cannot read the notification log', (select count(*) from notification_log) = 0);
reset role;

-- ================= names at sign-up (as postgres, like the auth service)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1@x', '{"first_name":"  Anne  Marie ","last_name":"le   goff"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'd2@x', '{"full_name":"Old Style"}');
select t.ok('family name in capitals, spaces cleaned', (select full_name from profiles where email = 'd1@x') = 'Anne Marie LE GOFF');
select t.ok('older sign-ups without first/last keep full_name', (select full_name from profiles where email = 'd2@x') = 'Old Style');

-- ================= last seen
select t.as(:S2); set role authenticated;
select t.ok('S2 records own last activity', t.rows('update profiles set last_seen_at = now() where id = ' || quote_literal(:S2)) = 1);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('T1 (coach) sees S2 last activity', (select last_seen_at from profiles where id = :S2) is not null);
select t.ok('T1 cannot write S2 last activity', t.rows('update profiles set last_seen_at = now() where id = ' || quote_literal(:S2)) = 0);
reset role;
select t.as(:S1); set role authenticated;
select t.ok('S1 cannot see S2 at all', (select count(*) from profiles where id = :S2) = 0);
reset role;

-- ================= account deletion
-- Give S2 some data first (as postgres): a session, a message, a device.
insert into athlete_docs (col, id, athlete_id, data) values ('sessions', 's-del', :S2, '{}');
insert into messages (athlete_id, sender_id, body) values (:S2, :S2, 'to be erased');
insert into push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://push.example/del', :S2, 'k', 'a');
select t.as(:T1); set role authenticated;
select t.err('a coach cannot delete an account', 'select public.admin_delete_user(' || quote_literal(:S2) || ')');
reset role;
select t.as(:S1); set role authenticated;
select t.err('a climber cannot delete an account', 'select public.admin_delete_user(' || quote_literal(:S2) || ')');
reset role;
select t.as(:A); set role authenticated;
select t.err('an admin cannot delete themselves', 'select public.admin_delete_user(' || quote_literal(:A) || ')');
select t.ok('admin deletes S2', (select count(*) from (select public.admin_delete_user(:S2)) x) = 1);
reset role;
select t.ok('S2 login is gone', (select count(*) from auth.users where id = :S2) = 0);
select t.ok('S2 profile is gone', (select count(*) from profiles where id = :S2) = 0);
select t.ok('S2 sessions and health data are gone', (select count(*) from athlete_docs where athlete_id = :S2) = 0);
select t.ok('S2 conversation is gone', (select count(*) from messages where athlete_id = :S2) = 0);
select t.ok('S2 devices are gone', (select count(*) from push_subscriptions where user_id = :S2) = 0);
select t.err('anon cannot delete accounts', 'set role anon; select public.admin_delete_user(' || quote_literal(:S1) || ')');
reset role;

-- ================= plans
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'trial@x', '{}'),
  ('00000000-0000-0000-0000-0000000000e2', 'std@x', '{}');
select t.ok('a new sign-up starts a 7-day trial',
  (select plan = 'trial' and trial_ends_at > now() + interval '6 days' from profiles where email = 'trial@x'));
select t.as(null);
update profiles set plan = 'standard', trial_ends_at = null where email = 'std@x';

select t.as('00000000-0000-0000-0000-0000000000e1'); set role authenticated;
select t.err('a climber cannot upgrade themselves', 'update profiles set plan = ''premium'' where email = ''trial@x''');
select t.err('a climber cannot extend their trial', 'update profiles set trial_ends_at = now() + interval ''1 year'' where email = ''trial@x''');
select t.ok('trial: sees the library', (select count(*) from exercises) > 100);
update profiles set health_consent_at = now() where email = 'trial@x';
select t.ok('trial: basic test saved', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''assessments'', ''a-t1'', ''00000000-0000-0000-0000-0000000000e1'', ''{"battery":"beginner"}'')') = 1);
select t.err('trial: full test refused', 'insert into athlete_docs (col, id, athlete_id, data) values (''assessments'', ''a-t2'', ''00000000-0000-0000-0000-0000000000e1'', ''{"battery":"advanced"}'')');
select t.ok('trial: session within the trial week', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-t1'', ''00000000-0000-0000-0000-0000000000e1'', ' || quote_literal(json_build_object('date', current_date + 3)::text) || ')') = 1);
select t.err('trial: no session after the trial', 'insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-t2'', ''00000000-0000-0000-0000-0000000000e1'', ' || quote_literal(json_build_object('date', current_date + 20)::text) || ')');
select t.err('trial: no messaging', 'insert into messages (athlete_id, body) values (''00000000-0000-0000-0000-0000000000e1'', ''hi'')');
select t.ok('trial: can ask for a plan', t.rows('insert into plan_requests (plan) values (''premium'')') = 1);
select t.err('trial: cannot ask on behalf of someone else', 'insert into plan_requests (user_id, plan) values (''00000000-0000-0000-0000-0000000000e2'', ''premium'')');
reset role;

select t.as('00000000-0000-0000-0000-0000000000e2'); set role authenticated;
select t.ok('standard: session far ahead allowed', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''sessions'', ''s-s1'', ''00000000-0000-0000-0000-0000000000e2'', ' || quote_literal(json_build_object('date', current_date + 25)::text) || ')') = 1);
select t.err('standard: no messaging', 'insert into messages (athlete_id, body) values (''00000000-0000-0000-0000-0000000000e2'', ''hi'')');
select t.ok('standard: does not see other requests', (select count(*) from plan_requests) = 0);
reset role;

-- The trial ends.
select t.as(null);
update profiles set trial_ends_at = now() - interval '1 minute' where email = 'trial@x';
select t.as('00000000-0000-0000-0000-0000000000e1'); set role authenticated;
select t.ok('expired: effective plan', public.plan_of('00000000-0000-0000-0000-0000000000e1') = 'expired');
select t.err('expired: cannot validate a session', 'update athlete_docs set data = data || ''{"status":"done"}'' where id = ''s-t1''');
select t.ok('expired: can still report pain', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''pain'', ''p-t1'', ''00000000-0000-0000-0000-0000000000e1'', ''{"eva":2}'')') = 1);
select t.ok('expired: back to free + assigned exercises', (select count(*) from exercises) < 5);
reset role;

select t.as(:A); set role authenticated;
select t.ok('admin sees plan requests', (select count(*) from plan_requests) = 1);
select t.ok('admin upgrades the climber', t.rows('update profiles set plan = ''premium'', trial_ends_at = null where email = ''trial@x''') = 1);
select t.ok('admin marks the request handled', t.rows('update plan_requests set handled_at = now()') = 1);
reset role;
select t.ok('upgraded: plan is premium again', public.plan_of('00000000-0000-0000-0000-0000000000e1') = 'premium');

-- ================= video calls (premium)
-- Coach T1 with two climbers: C1 premium, C2 standard.
select t.as(null);
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'c1@x', '{}'), ('00000000-0000-0000-0000-0000000000f2', 'c2@x', '{}');
update profiles set plan = 'premium', teacher_id = :T1 where email = 'c1@x';
update profiles set plan = 'standard', teacher_id = :T1 where email = 'c2@x';

select t.as(:T1); set role authenticated;
select t.ok('coach publishes slots', t.rows('insert into call_slots (starts_at) values
  (date_trunc(''month'', now()) + interval ''1 month 3 days 18 hours''),
  (date_trunc(''month'', now()) + interval ''1 month 10 days 18 hours''),
  (date_trunc(''month'', now()) + interval ''2 months 3 days 18 hours'')') = 3);
select t.err('no slot in the past', 'insert into call_slots (starts_at) values (now() - interval ''1 hour'')');
reset role;
select t.as('00000000-0000-0000-0000-0000000000f2'); set role authenticated;
select t.ok('standard climber sees the coach slots', (select count(*) from call_slots) = 3);
select t.err('standard climber cannot book', 'update call_slots set booked_by = auth.uid() where starts_at = (select min(starts_at) from call_slots)');
reset role;
select t.as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select t.ok('premium climber books a slot', t.rows('update call_slots set booked_by = auth.uid() where starts_at = (select min(starts_at) from call_slots)') = 1);
select t.ok('booking time is stamped', (select booked_at is not null from call_slots where booked_by = auth.uid()));
select t.err('only one call per month', 'update call_slots set booked_by = auth.uid() where starts_at = (select min(starts_at) from call_slots where booked_by is null)');
select t.ok('next month is fine', t.rows('update call_slots set booked_by = auth.uid() where starts_at = (select max(starts_at) from call_slots)') = 1);
select t.err('climber cannot move a slot', 'update call_slots set starts_at = starts_at + interval ''1 day'' where booked_by = auth.uid()');
select t.ok('climber cancels a booking more than 24 h ahead', t.rows('update call_slots set booked_by = null where starts_at = (select max(starts_at) from call_slots where booked_by = auth.uid())') = 1);
select t.err('climber cannot publish slots', 'insert into call_slots (starts_at) values (now() + interval ''3 days'')');
reset role;
select t.as('00000000-0000-0000-0000-0000000000f2'); set role authenticated;
select t.ok('others no longer see a booked slot', (select count(*) from call_slots) = 2);
select t.ok('cannot take a booked slot (invisible, nothing updated)', t.rows('update call_slots set booked_by = auth.uid() where booked_by is not null') = 0);
reset role;
select t.as(:S1); set role authenticated;
select t.ok('a climber of another coach sees nothing', (select count(*) from call_slots) = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('coach sees the booking', (select count(*) from call_slots where booked_by is not null) = 1);
select t.ok('coach can remove a slot', t.rows('delete from call_slots where booked_by is null and starts_at = (select max(starts_at) from call_slots)') = 1);
reset role;
select t.as(null);

-- ================= training profile and session templates
-- S1: expired trial, coach A (admin), no health consent. F1: premium, coach T1.
select t.as(:S1); set role authenticated;
select t.ok('expired, no consent: the climber keeps their training profile up to date', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''prefs'', ''prefs-s1'', ' || quote_literal(:S1) || ', ''{"gradeSport":"7a"}'')') = 1);
select t.err('expired: no new session template', 'insert into athlete_docs (col, id, athlete_id, data) values (''routines'', ''r-s1'', ' || quote_literal(:S1) || ', ''{}'')');
select t.err('cannot write the training profile of someone else', 'insert into athlete_docs (col, id, athlete_id, data) values (''prefs'', ''prefs-x'', ''00000000-0000-0000-0000-0000000000f1'', ''{}'')');
reset role;
select t.as(:T1); set role authenticated;
select t.ok('another coach does not see it', (select count(*) from athlete_docs where col = 'prefs') = 0);
select t.ok('coach saves a template of their own', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''routines'', ''r-t1'', ' || quote_literal(:T1) || ', ''{"name":"Force"}'')') = 1);
reset role;
select t.as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select t.ok('premium climber saves a template', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''routines'', ''r-f1'', ''00000000-0000-0000-0000-0000000000f1'', ''{"name":"Mardi"}'')') = 1);
select t.ok('a climber only sees their own templates', (select count(*) from athlete_docs where col = 'routines') = 1);
select t.ok('nor the profile of another climber', (select count(*) from athlete_docs where col = 'prefs') = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('the coach sees the templates of their climbers too', (select count(*) from athlete_docs where col = 'routines') = 2);
reset role;
select t.as(:A); set role authenticated;
select t.ok('their coach (here the admin) reads the training profile', (select count(*) from athlete_docs where col = 'prefs' and athlete_id = :S1) = 1);
reset role;
select t.as(null);

-- ================= videos, logbook and media storage
-- F1: premium, coach T1. F2: standard, coach T1. S1: expired trial, coach A.
select t.as('00000000-0000-0000-0000-0000000000f2'); set role authenticated;
select t.err('standard: cannot send a video for analysis', 'insert into athlete_docs (col, id, athlete_id, data) values (''videos'', ''v-f2'', ''00000000-0000-0000-0000-0000000000f2'', ''{}'')');
select t.ok('standard: logs an ascent', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''ascents'', ''a-f2'', ''00000000-0000-0000-0000-0000000000f2'', ''{"grade":"7a"}'')') = 1);
select t.err('standard: cannot upload a clip', 'insert into storage.objects (bucket_id, name) values (''media'', ''00000000-0000-0000-0000-0000000000f2/clip.mp4'')');
reset role;
select t.as('00000000-0000-0000-0000-0000000000f1'); set role authenticated;
select t.ok('premium: sends a video for analysis', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''videos'', ''v-f1'', ''00000000-0000-0000-0000-0000000000f1'', ''{"notes":[]}'')') = 1);
select t.ok('premium: uploads the clip into their folder', t.rows('insert into storage.objects (bucket_id, name) values (''media'', ''00000000-0000-0000-0000-0000000000f1/clip.mp4'')') = 1);
select t.err('cannot upload into another climber folder', 'insert into storage.objects (bucket_id, name) values (''media'', ''00000000-0000-0000-0000-0000000000f2/x.mp4'')');
select t.err('cannot upload outside a climber folder', 'insert into storage.objects (bucket_id, name) values (''media'', ''loose.mp4'')');
select t.ok('premium: sees own clip only', (select count(*) from storage.objects) = 1);
reset role;
select t.as(:S1); set role authenticated;
select t.ok('expired: can still log an ascent', t.rows('insert into athlete_docs (col, id, athlete_id, data) values (''ascents'', ''a-s1'', ' || quote_literal(:S1) || ', ''{}'')') = 1);
select t.err('expired: no video', 'insert into athlete_docs (col, id, athlete_id, data) values (''videos'', ''v-s1'', ' || quote_literal(:S1) || ', ''{}'')');
select t.ok('another climber sees no media', (select count(*) from storage.objects) = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('coach comments the video', t.rows('update athlete_docs set data = data || ''{"notes":[{"t":12,"text":"hanche"}]}'' where id = ''v-f1''') = 1);
select t.ok('coach records a voice note for a standard climber', t.rows('insert into storage.objects (bucket_id, name) values (''media'', ''00000000-0000-0000-0000-0000000000f2/voice.webm'')') = 1);
select t.ok('coach sees the media of their climbers', (select count(*) from storage.objects) = 2);
select t.ok('coach reads the logbook', (select count(*) from athlete_docs where col = 'ascents') = 1);
select t.ok('coach deletes own voice note', t.rows('delete from storage.objects where name like ''%voice.webm''') = 1);
select t.ok('coach cannot delete the climber clip', t.rows('delete from storage.objects where name like ''%clip.mp4''') = 0);
reset role;
select t.as(null);

-- ================= exercise demos, billing fields, weekly email
select t.as(:T1); set role authenticated;
select t.ok('coach adds a demo video to an exercise', t.rows('insert into exercise_demos (exercise_id, path) select id, ''demo/fd03.mp4'' from exercises where slug = ''fd03''') = 1);
select t.ok('coach uploads the demo file', t.rows('insert into storage.objects (bucket_id, name) values (''exercise-media'', ''x/fd03.mp4'')') = 1);
select t.err('a demo is credited to its real author', 'insert into exercise_demos (exercise_id, path, added_by) select id, ''x.mp4'', ' || quote_literal(:A) || ' from exercises where slug = ''fd02''');
reset role;
select t.as(:S1); set role authenticated;
select t.ok('a climber sees the demo of an exercise they can see', (select count(*) from exercise_demos) = 1);
select t.ok('a climber can play the demo file', (select count(*) from storage.objects where bucket_id = 'exercise-media') = 1);
select t.err('a climber cannot add a demo', 'insert into exercise_demos (exercise_id, path) select id, ''y.mp4'' from exercises where slug = ''fd03''');
select t.err('a climber cannot upload a demo file', 'insert into storage.objects (bucket_id, name) values (''exercise-media'', ''y.mp4'')');
select t.ok('a climber turns the weekly email off', t.rows('update profiles set weekly_email = false where id = ' || quote_literal(:S1)) = 1);
select t.err('a climber cannot set their billing customer', 'update profiles set stripe_customer_id = ''cus_x'' where id = ' || quote_literal(:S1));
reset role;
select t.as(:A); set role authenticated;
select t.err('even an admin cannot fake a subscription status', 'update profiles set subscription_status = ''active'' where id = ' || quote_literal(:S1));
reset role;
select t.as(null);
select t.ok('the payment webhook (service) sets billing fields', t.rows('update profiles set stripe_customer_id = ''cus_1'', subscription_status = ''active'', plan = ''standard'' where id = ' || quote_literal(:S1)) = 1);

-- ================= network: declared region, languages, reciprocal directory
select t.as(:T1); set role authenticated;
select t.ok('a coach declares region, languages and joins the directory', t.rows('update profiles set region = ''Occitanie'', languages = ''{fr,en}'', directory_optin = true where id = ' || quote_literal(:T1)) = 1);
reset role;
select t.as(:S1); set role authenticated;
select t.ok('outside the directory, a climber sees nobody in it', (select count(*) from directory()) = 0);
select t.ok('a climber joins the directory', t.rows('update profiles set region = ''Occitanie'', directory_optin = true where id = ' || quote_literal(:S1)) = 1);
select t.ok('once in, they see the coach who opted in, not themselves', (select count(*) from directory()) = 1 and (select count(*) from directory() where id = :T1 and languages = '{fr,en}') = 1);
select t.ok('the directory does not open the profiles table', (select count(*) from profiles where id = :T1) = 0);
reset role;
select t.as(:S2); set role authenticated;
select t.ok('a climber who did not opt in is not listed and sees nothing', (select count(*) from directory()) = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('the coach sees the climber who opted in, only them', (select count(*) from directory()) = 1);
reset role;
select t.as(null);

-- ================= coach applications: two watermarked documents, an admin decides
\set P '''00000000-0000-0000-0000-0000000000a1'''
insert into auth.users (id, email) values (:P, 'pro@x');
update profiles set teacher_id = :T1 where id = :P;
select t.as(:P); set role authenticated;
select t.ok('a climber uploads their pro card into their own folder', t.rows('insert into storage.objects (bucket_id, name) values (''pro-docs'', ''00000000-0000-0000-0000-0000000000a1/card.jpg'')') = 1);
select t.ok('and their insurance certificate', t.rows('insert into storage.objects (bucket_id, name) values (''pro-docs'', ''00000000-0000-0000-0000-0000000000a1/ins.jpg'')') = 1);
select t.err('a climber cannot upload into someone else''s folder', 'insert into storage.objects (bucket_id, name) values (''pro-docs'', ''00000000-0000-0000-0000-0000000000c1/x.jpg'')');
select t.err('an application must point at files the applicant uploaded', 'insert into coach_applications (card_path, insurance_path) values (''00000000-0000-0000-0000-0000000000a1/card.jpg'', ''00000000-0000-0000-0000-0000000000a1/nope.jpg'')');
select t.err('an applicant cannot approve themselves on submission', 'insert into coach_applications (card_path, insurance_path, status) values (''00000000-0000-0000-0000-0000000000a1/card.jpg'', ''00000000-0000-0000-0000-0000000000a1/ins.jpg'', ''approved'')');
select t.ok('a climber applies to become a coach', t.rows('insert into coach_applications (card_path, insurance_path, message) values (''00000000-0000-0000-0000-0000000000a1/card.jpg'', ''00000000-0000-0000-0000-0000000000a1/ins.jpg'', ''DE JEPE'')') = 1);
select t.err('one pending application at a time', 'insert into coach_applications (card_path, insurance_path) values (''00000000-0000-0000-0000-0000000000a1/ins.jpg'', ''00000000-0000-0000-0000-0000000000a1/card.jpg'')');
select t.ok('the applicant cannot change their application', t.rows('update coach_applications set status = ''approved''') = 0);
select t.err('the applicant cannot decide', 'select decide_coach_application((select id from coach_applications limit 1), true)');
select t.ok('the applicant cannot delete their documents', t.rows('delete from storage.objects where bucket_id = ''pro-docs''') = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('their coach sees neither the application nor the documents', (select count(*) from coach_applications) = 0
  and (select count(*) from storage.objects where bucket_id = 'pro-docs') = 0);
select t.err('a coach cannot decide', 'select decide_coach_application((select id from coach_applications limit 1), true)');
reset role;
select t.as(:S2); set role authenticated;
select t.ok('another climber sees nothing', (select count(*) from coach_applications) = 0
  and (select count(*) from storage.objects where bucket_id = 'pro-docs') = 0);
reset role;
select t.as(:A); set role authenticated;
select t.ok('the admin sees the application and both documents', (select count(*) from coach_applications where status = 'pending') = 1
  and (select count(*) from storage.objects where bucket_id = 'pro-docs') = 2);
select decide_coach_application((select id from coach_applications where user_id = :P), false, 'Carte expirée');
reset role;
select t.ok('a refusal keeps the climber a climber, with the reason', (select role from profiles where id = :P) = 'student'
  and (select reason from coach_applications where user_id = :P) = 'Carte expirée');
select t.as(:P); set role authenticated;
select t.ok('a refused climber may apply again', t.rows('insert into coach_applications (card_path, insurance_path) values (''00000000-0000-0000-0000-0000000000a1/card.jpg'', ''00000000-0000-0000-0000-0000000000a1/ins.jpg'')') = 1);
reset role;
select t.as(:A); set role authenticated;
select decide_coach_application((select id from coach_applications where user_id = :P and status = 'pending'), true);
select t.err('a decision is final', 'select decide_coach_application((select id from coach_applications where user_id = ' || quote_literal(:P) || ' and status = ''approved''), false)');
reset role;
select t.ok('approval makes them a coach, without a coach of their own', (select role = 'teacher' and teacher_id is null from profiles where id = :P));
select t.ok('the documents are kept after the decision', (select count(*) from storage.objects where bucket_id = 'pro-docs') = 2);
select t.as(:P); set role authenticated;
select t.ok('the new coach still reads their own documents', (select count(*) from storage.objects where bucket_id = 'pro-docs') = 2);
select t.err('a coach cannot apply again', 'insert into coach_applications (card_path, insurance_path) values (''00000000-0000-0000-0000-0000000000a1/card.jpg'', ''00000000-0000-0000-0000-0000000000a1/ins.jpg'')');
select t.err('a coach cannot upload into pro-docs', 'insert into storage.objects (bucket_id, name) values (''pro-docs'', ''00000000-0000-0000-0000-0000000000a1/more.jpg'')');
reset role;
select t.as(:A); set role authenticated;
select t.ok('only an admin deletes the documents', t.rows('delete from storage.objects where bucket_id = ''pro-docs''') = 2);
reset role;
select t.as(null);

-- ================= terms accepted at sign-up
\set L1 '''00000000-0000-0000-0000-000000000711'''
\set L2 '''00000000-0000-0000-0000-000000000712'''
\set L3 '''00000000-0000-0000-0000-000000000713'''
insert into auth.users (id, email, raw_user_meta_data) values
 (:L1, 'l1@x', '{"first_name":"Lou","last_name":"Martin","terms_version":"2026-12-27-projet","min_age":"18","accepted_at":"2001-01-01"}'),
 (:L2, 'l2@x', '{}'),
 (:L3, 'l3@x', '{"terms_version":"<b>x</b> not a version","min_age":"abc"}');
select t.ok('sign-up records the version, the declared age and the server date',
  (select version = '2026-12-27-projet' and min_age = 18 and accepted_at > now() - interval '1 minute' from terms_acceptances where user_id = :L1));
select t.ok('sign-up still formats the name', (select full_name from profiles where id = :L1) = 'Lou MARTIN');
select t.ok('without a (valid) version: account created, nothing recorded',
  (select count(*) from profiles where id in (:L2, :L3)) = 2 and not exists (select 1 from terms_acceptances where user_id in (:L2, :L3)));
update profiles set teacher_id = :T1 where id = :L1;
select t.as(:L1); set role authenticated;
select t.ok('a user reads their own acceptance', (select count(*) from terms_acceptances) = 1);
select t.err('a user cannot backdate their acceptance', 'update terms_acceptances set accepted_at = now() - interval ''1 year''');
select t.err('a user cannot erase their acceptance', 'delete from terms_acceptances');
select t.err('a user cannot add an acceptance', 'insert into terms_acceptances (user_id, version) values (' || quote_literal(:L1) || ', ''v2'')');
reset role;
select t.as(:L2); set role authenticated;
select t.ok('another user sees no acceptance', (select count(*) from terms_acceptances) = 0);
reset role;
select t.as(:T1); set role authenticated;
select t.ok('their coach sees no acceptance', (select count(*) from terms_acceptances) = 0);
reset role;
select t.as(:A); set role authenticated;
select t.ok('an admin sees the acceptance', (select count(*) from terms_acceptances where user_id = :L1) = 1);
select t.err('an admin cannot change an acceptance', 'update terms_acceptances set version = ''v2''');
reset role;
select t.as(null);
delete from auth.users where id in (:L1, :L2, :L3);
select t.ok('the acceptance goes away with the account', (select count(*) from terms_acceptances) = 0);

-- ================= subscription contracts: orders, withdrawal, cancellation
\set C1 '''00000000-0000-0000-0000-000000000811'''
\set C2 '''00000000-0000-0000-0000-000000000812'''
\set O1 '''00000000-0000-0000-0000-0000000008a1'''
\set O2 '''00000000-0000-0000-0000-0000000008a2'''
\set O3 '''00000000-0000-0000-0000-0000000008a3'''
insert into auth.users (id, email) values (:C1, 'c1@x'), (:C2, 'c2@x');
update profiles set teacher_id = :T1 where id = :C1;
-- As the Edge Functions do (service role): O1 can still be withdrawn from (last day today), O2 no longer, O3 was never paid.
insert into subscription_orders (id, user_id, plan, period, amount, terms_version, start_now, stripe_subscription_id, concluded_at, withdraw_until, status) values
 (:O1, :C1, 'premium', 'year', 49000, 'v1', true, 'sub_1', now() - interval '14 days', (now() at time zone 'Europe/Paris')::date, 'active'),
 (:O2, :C1, 'standard', 'month', 990, 'v1', false, 'sub_2', now() - interval '15 days', (now() at time zone 'Europe/Paris')::date - 1, 'active');
insert into subscription_orders (id, user_id, plan, period, amount, terms_version, start_now) values (:O3, :C1, 'standard', 'month', 990, 'v1', false);
select t.ok('the express request is dated by the server', (select requested_at > now() - interval '1 minute' from subscription_orders where id = :O1));
select t.err('the express request cannot be rewritten, even by the service role', 'update subscription_orders set start_now = true where id = ' || quote_literal(:O2));
select t.err('nor its date', 'update subscription_orders set requested_at = now() - interval ''1 year'' where id = ' || quote_literal(:O1));
select t.err('nor the end of the withdrawal period', 'update subscription_orders set withdraw_until = withdraw_until - 5 where id = ' || quote_literal(:O1));
select t.err('a contract cannot be given to someone else', 'update subscription_orders set user_id = ' || quote_literal(:C2) || ' where id = ' || quote_literal(:O1));
select t.err('a concluded contract always has a withdrawal deadline', 'update subscription_orders set concluded_at = now() where id = ' || quote_literal(:O3));

select t.as(:C1); set role authenticated;
select t.ok('a climber reads their own contracts', (select count(*) from subscription_orders) = 3);
select t.err('a climber cannot write an order', 'insert into subscription_orders (user_id, plan, period, amount) values (' || quote_literal(:C1) || ', ''standard'', ''month'', 1)');
select t.err('a climber cannot change an order', 'update subscription_orders set withdraw_until = ''2099-01-01''');
select t.err('a climber cannot write a declaration directly', 'insert into subscription_notices (order_id, user_id, kind, name, email, given_at) values (' || quote_literal(:O2) || ', ' || quote_literal(:C1) || ', ''withdrawal'', ''C'', ''c1@x.fr'', now() - interval ''10 days'')');
select t.err('no withdrawal after the last day', 'select give_notice(' || quote_literal(:O2) || ', ''withdrawal'', ''C One'', ''c1@x.fr'')');
select t.err('nothing to withdraw from before payment', 'select give_notice(' || quote_literal(:O3) || ', ''withdrawal'', ''C One'', ''c1@x.fr'')');
select t.err('a withdrawal needs a name', 'select give_notice(' || quote_literal(:O1) || ', ''withdrawal'', '' '', ''c1@x.fr'')');
select t.err('and an address for the acknowledgement', 'select give_notice(' || quote_literal(:O1) || ', ''withdrawal'', ''C One'', ''nowhere'')');
select t.err('unknown declarations are refused', 'select give_notice(' || quote_literal(:O1) || ', ''refund'', ''C One'', ''c1@x.fr'')');
select t.ok('withdrawal accepted on the last day, dated by the server',
  (select kind = 'withdrawal' and name = 'C One' and given_at > now() - interval '1 minute' and settled_at is null from give_notice(:O1, 'withdrawal', ' C One ', 'c1@x.fr')));
select t.ok('withdrawing twice gives back the same declaration',
  (select n.name = 'C One' from give_notice(:O1, 'withdrawal', 'Other', 'other@x.fr') n));
select t.ok('and records only one', (select count(*) from subscription_notices) = 1);
select t.err('no cancellation after a withdrawal', 'select give_notice(' || quote_literal(:O1) || ', ''cancellation'', ''C One'', ''c1@x.fr'')');
select t.ok('cancellation accepted at any time', (select kind = 'cancellation' from give_notice(:O2, 'cancellation', 'C One', 'c1@x.fr')));
select t.ok('cancelling twice gives back the same declaration', (select n.name = 'C One' from give_notice(:O2, 'cancellation', 'Other', 'c1@x.fr') n));
select t.err('a climber cannot change their declaration', 'update subscription_notices set refund_amount = 49000');
select t.err('nor erase it', 'delete from subscription_notices');
reset role;
select t.err('a declaration cannot be rewritten, even by the service role', 'update subscription_notices set given_at = now() - interval ''1 day''');
-- Stripe followed, then the end was undone (Dashboard): cancelling again is a new declaration.
update subscription_notices set settled_at = now() where order_id = :O2;
select t.as(:C1); set role authenticated;
select t.ok('once undone, a new cancellation is accepted', (select n.settled_at is null from give_notice(:O2, 'cancellation', 'C One', 'c1@x.fr') n));
reset role;
update subscription_orders set status = 'canceled', ends_at = now() where id = :O2;
update subscription_notices set settled_at = now() where order_id = :O2;

select t.as(:C2); set role authenticated;
select t.ok('someone else sees no contract', (select count(*) from subscription_orders) = 0 and (select count(*) from subscription_notices) = 0);
select t.err('nor can they cancel it', 'select give_notice(' || quote_literal(:O2) || ', ''cancellation'', ''X'', ''x@x.fr'')');
reset role;
select t.as(:T1); set role authenticated;
select t.ok('their coach sees no contract', (select count(*) from subscription_orders) = 0 and (select count(*) from subscription_notices) = 0);
reset role;
select t.as(:A); set role authenticated;
select t.ok('an admin sees contracts and declarations', (select count(*) from subscription_orders) = 3 and (select count(*) from subscription_notices) = 3);
select t.err('an admin cannot change a contract', 'update subscription_orders set start_now = true');
reset role;
-- A climber who became a coach keeps the right to cancel.
update profiles set role = 'teacher', teacher_id = null where id = :C1;
insert into subscription_orders (user_id, plan, period, amount, stripe_subscription_id, concluded_at, withdraw_until, status)
  values (:C1, 'standard', 'month', 990, 'sub_4', now() - interval '60 days', current_date - 46, 'active');
select t.as(:C1); set role authenticated;
select t.ok('a former climber can still cancel', (select n.kind = 'cancellation' from give_notice((select id from subscription_orders where stripe_subscription_id = 'sub_4'), 'cancellation', 'C One', 'c1@x.fr') n));
reset role;
select t.as(null);
delete from auth.users where id in (:C1, :C2);
select t.ok('the evidence outlives the account, without a link to it',
  (select count(*) from subscription_orders where user_id is null) = 4 and (select count(*) from subscription_notices where user_id is null) = 4);
delete from subscription_notices; delete from subscription_orders;

-- ================= an admin deleting an account: files and subscription first
-- E1: climber with files, a booked call and a running subscription. E2: coach of E3.
\set E1 '''00000000-0000-0000-0000-000000000e01'''
\set E2 '''00000000-0000-0000-0000-000000000e02'''
\set E3 '''00000000-0000-0000-0000-000000000e03'''
insert into auth.users (id, email) values (:E1, 'e1@x'), (:E2, 'e2@x'), (:E3, 'e3@x');
update profiles set role = 'teacher' where id = :E2;
update profiles set teacher_id = :E2 where id in (:E1, :E3);
update profiles set stripe_customer_id = 'cus_e1', subscription_status = 'active' where id = :E1;
insert into call_slots (coach_id, starts_at, booked_by, booked_at) values (:E2, now() + interval '2 hours', :E1, now());
insert into storage.objects (bucket_id, name, owner) values
  ('media', '00000000-0000-0000-0000-000000000e01/clip.mp4', :E1),
  ('pro-docs', '00000000-0000-0000-0000-000000000e01/card.jpg', :E1),
  ('media', '00000000-0000-0000-0000-000000000e03/clip.mp4', :E3),
  ('media', '00000000-0000-0000-0000-000000000e03/voice.webm', :E2),
  ('exercise-media', 'x/e2-demo.mp4', :E2);

select t.as(:A); set role authenticated;
select t.ok('an admin lists the files of an account, in every bucket', (select count(*) from account_storage_files(:E1)) = 2);
select t.ok('for a coach: the voice notes they recorded, not the clips nor the demos', (select count(*) from account_storage_files(:E2)) = 1
  and (select path from account_storage_files(:E2)) like '%e03/voice.webm');
select t.ok('nothing blocks an admin deleting someone else, even subscribed', admin_deletion_block(:E1) is null);
select t.ok('their own account does not go this way', admin_deletion_block(:A) = 'self');
select t.ok('an unknown account is reported', admin_deletion_block('00000000-0000-0000-0000-00000000dead') = 'not_found');
select t.err('called directly, a running subscription blocks it', 'select admin_delete_user(' || quote_literal(:E1) || ')');
reset role; select t.as(null);
update profiles set subscription_status = 'canceled' where id = :E1;   -- what the Edge Function does
select t.as(:A); set role authenticated;
select t.err('and so do files left in Storage', 'select admin_delete_user(' || quote_literal(:E1) || ')');
reset role;
select t.ok('a refused admin deletion leaves the account in place', exists (select 1 from auth.users where id = :E1));

select t.as(:E2); set role authenticated;
select t.ok('a coach cannot list the files of their climber this way', (select count(*) from account_storage_files(:E3)) = 0);
select t.ok('they can list their own', (select count(*) from account_storage_files(:E2)) = 1);
select t.ok('a coach is told they may not delete an account', admin_deletion_block(:E3) = 'forbidden');
reset role;
select t.as(:E1); set role authenticated;
select t.ok('a climber cannot list the files of others', (select count(*) from account_storage_files(:E3)) = 0);
select t.ok('nor delete another account', admin_deletion_block(:E3) = 'forbidden');
reset role; select t.as(null);
delete from storage.objects where name like '00000000-0000-0000-0000-000000000e01/%';
select t.as(:A); set role authenticated;
select admin_delete_user(:E1);
reset role; select t.as(null);
select t.ok('once settled, the admin deletes the account, and the call they booked is freed',
  not exists (select 1 from auth.users where id = :E1) and (select booked_by is null from call_slots where coach_id = :E2));
delete from storage.objects where name like '%e03/voice.webm';
select t.as(:A); set role authenticated;
select admin_delete_user(:E2);
reset role; select t.as(null);
select t.ok('a coach deleted by an admin: their climber stays, with their files', not exists (select 1 from profiles where id = :E2)
  and (select teacher_id is null from profiles where id = :E3)
  and exists (select 1 from storage.objects where name like '%e03/clip.mp4'));

-- ================= deleting one's own account
-- D1: climber of D2, with data, files and a subscription. D2: coach. D3: other climber of D2.
-- D4: second admin, coaching D5.
\set D1 '''00000000-0000-0000-0000-0000000009d1'''
\set D2 '''00000000-0000-0000-0000-0000000009d2'''
\set D3 '''00000000-0000-0000-0000-0000000009d3'''
\set D4 '''00000000-0000-0000-0000-0000000009d4'''
\set D5 '''00000000-0000-0000-0000-0000000009d5'''
insert into auth.users (id, email) values (:D1, 'd1@x'), (:D2, 'd2@x'), (:D3, 'd3@x'), (:D4, 'd4@x'), (:D5, 'd5@x');
update profiles set role = 'teacher' where id = :D2;
update profiles set role = 'admin' where id = :D4;
update profiles set teacher_id = :D2, plan = 'premium', health_consent_at = now() where id in (:D1, :D3);
update profiles set teacher_id = :D4 where id = :D5;
insert into athlete_docs (col, id, athlete_id, data, updated_by) values
  ('sessions', 's-d1', :D1, '{}', :D2), ('pain', 'p-d1', :D1, '{}', :D1), ('sessions', 's-d3', :D3, '{}', :D2);
-- The server stamps the sender of a message, hence one insert per person.
select t.as(:D1); insert into messages (athlete_id, body) values (:D1, 'hello');
select t.as(:D2); insert into messages (athlete_id, body) values (:D3, 'from the coach');
select t.as(:D3); insert into messages (athlete_id, body) values (:D3, 'from the climber');
select t.as(null);
insert into exercises (author_id, visibility, title) values (:D2, 'library', '{"fr":"D2 exercise"}');
insert into call_slots (coach_id, starts_at, booked_by, booked_at) values (:D4, now() + interval '2 hours', :D1, now());
insert into storage.objects (bucket_id, name, owner) values
  ('media', '00000000-0000-0000-0000-0000000009d1/clip.mp4', :D1),
  ('media', '00000000-0000-0000-0000-0000000009d1/voice.webm', :D2),
  ('pro-docs', '00000000-0000-0000-0000-0000000009d1/card.jpg', :D1),
  ('media', '00000000-0000-0000-0000-0000000009d3/clip.mp4', :D3),
  ('media', '00000000-0000-0000-0000-0000000009d3/voice.webm', :D2),
  ('exercise-media', 'x/d2-demo.mp4', :D2);
create table t.before as select (select count(*) from auth.users) as users, (select count(*) from athlete_docs) as docs;

select t.as(:D1); set role authenticated;
select t.ok('a climber lists all their files: clip, voice note received, coach document', (select count(*) from my_storage_files()) = 3
  and not exists (select 1 from my_storage_files() where path not like '00000000-0000-0000-0000-0000000009d1/%'));
select t.err('no deletion while files remain in Storage', 'select delete_my_account()');
select t.err('there is no way to name another account', 'select delete_my_account(' || quote_literal(:D3) || ')');
select t.err('a climber still cannot use the admin deletion', 'select admin_delete_user(' || quote_literal(:D1) || ')');
reset role; select t.as(null);
delete from storage.objects where name like '00000000-0000-0000-0000-0000000009d1/%';   -- what the Edge Function does
update profiles set subscription_status = 'active' where id = :D1;
select t.as(:D1); set role authenticated;
select t.ok('a running subscription blocks the deletion', account_deletion_block() = 'subscription');
select t.err('and the server refuses it', 'select delete_my_account()');
reset role; select t.as(null);
update profiles set subscription_status = 'past_due' where id = :D1;
select t.as(:D1); set role authenticated;
select t.err('an unpaid subscription blocks it too', 'select delete_my_account()');
reset role; select t.as(null);
select t.ok('a refused deletion leaves everything in place', (select count(*) from auth.users) = (select users from t.before)
  and (select count(*) from athlete_docs) = (select docs from t.before));
update profiles set subscription_status = 'canceled' where id = :D1;
select t.as(:D1); set role authenticated;
select t.ok('once cancelled, nothing blocks it', account_deletion_block() is null);
select delete_my_account();
reset role; select t.as(null);
select t.ok('the climber deleted their own account, and only that one', not exists (select 1 from auth.users where id = :D1)
  and not exists (select 1 from profiles where id = :D1) and (select count(*) from auth.users) = (select users - 1 from t.before));
select t.ok('their sessions, pain log and messages are gone, not those of others', not exists (select 1 from athlete_docs where athlete_id = :D1)
  and not exists (select 1 from messages where athlete_id = :D1) and (select count(*) from athlete_docs) = (select docs - 2 from t.before));
select t.ok('a call booked for the same day is freed', (select booked_by is null and booked_at is null from call_slots where coach_id = :D4));

select t.as(:D2); set role authenticated;
select t.ok('a coach lists the voice notes they recorded, not the climbers'' clips nor the demos', (select count(*) from my_storage_files()) = 1
  and (select path from my_storage_files()) like '%9d3/voice.webm');
reset role; select t.as(null);
delete from storage.objects where name like '%9d3/voice.webm';
select t.as(:D2); set role authenticated;
select delete_my_account();
reset role; select t.as(null);
select t.ok('a coach deleted their account: their climber stays, without a coach', not exists (select 1 from profiles where id = :D2)
  and (select teacher_id is null and role = 'student' from profiles where id = :D3));
select t.ok('the climber keeps their sessions and messages, the coach''s messages go', (select count(*) from athlete_docs where athlete_id = :D3) = 1
  and (select count(*) from messages where athlete_id = :D3) = 1);
select t.ok('the coach''s exercises stay in the library, without an author', (select author_id is null from exercises where title ->> 'fr' = 'D2 exercise'));

select t.as(:D4); set role authenticated;
select delete_my_account();
reset role; select t.as(null);
select t.ok('an admin can leave while another active admin remains', not exists (select 1 from profiles where id = :D4)
  and (select teacher_id is null from profiles where id = :D5));
select t.as(:A); set role authenticated;
select t.ok('the last admin is told why', account_deletion_block() = 'last_admin');
select t.err('the last admin cannot delete their account', 'select delete_my_account()');
reset role; select t.as(null);
update profiles set role = 'admin', status = 'suspended' where id = :D5;
select t.as(:A); set role authenticated;
select t.err('a suspended admin does not count as another admin', 'select delete_my_account()');
reset role; select t.as(null);
select t.ok('the last admin is still there', exists (select 1 from auth.users where id = :A));
set role authenticated;
select t.err('without a signed-in user, nothing is deleted', 'select delete_my_account()');
reset role;

-- ================= anon
select t.as(null); set role anon;
select t.err('anon cannot use the directory', 'select count(*) from directory()');
reset role;
select t.as(null); set role anon;
select t.err('anon cannot read exercises', 'select count(*) from exercises');
select t.err('anon cannot read sessions', 'select count(*) from athlete_docs');
select t.err('anon cannot read messages', 'select count(*) from messages');
select t.err('anon cannot read calendar tokens', 'select count(*) from calendar_tokens');
select t.err('anon cannot read coach applications', 'select count(*) from coach_applications');
select t.err('anon cannot read terms acceptances', 'select count(*) from terms_acceptances');
select t.err('anon cannot read contracts', 'select count(*) from subscription_orders');
select t.err('anon cannot read declarations', 'select count(*) from subscription_notices');
select t.err('anon cannot declare anything', 'select give_notice(gen_random_uuid(), ''cancellation'', ''X'', ''x@x.fr'')');
select t.err('anon cannot delete an account', 'select delete_my_account()');
select t.err('anon cannot list files', 'select count(*) from my_storage_files()');
select t.err('nor those of an account', 'select count(*) from account_storage_files(' || quote_literal(:S1) || ')');
select t.err('anon cannot ask whether an account can be deleted', 'select admin_deletion_block(' || quote_literal(:S1) || ')');
reset role;
