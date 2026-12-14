-- ============================================================
-- HR REFERRAL SYSTEM — DATABASE SCHEMA  (safe to re-run)
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query).
-- This script is idempotent: running it on a fresh OR partially set-up
-- database will not error on "already exists".
-- ============================================================

-- ---------- ENUMS ----------
do $$ begin
  create type user_role as enum ('admin', 'bl', 'hr');
exception when duplicate_object then null; end $$;
-- OL (looks after several branches). A new enum value can't be used in the same
-- run that adds it, so the policies below compare my_role()::text.
alter type user_role add value if not exists 'ol';

do $$ begin
  create type app_stage as enum (
    'inbox','inprocess','background_check','decision_pending','accepted','rejected'
  );
exception when duplicate_object then null; end $$;

-- ---------- PROFILES (extends auth.users) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text not null,
  role        user_role not null default 'bl',
  branch      text,
  must_change_password boolean not null default false,
  created_at  timestamptz not null default now()
);
-- add column if an older profiles table already existed
alter table public.profiles add column if not exists must_change_password boolean not null default false;

-- branches an OL looks after
alter table public.profiles add column if not exists branches text[] not null default '{}';

-- ---------- REFERRALS ----------
create table if not exists public.referrals (
  id                uuid primary key default gen_random_uuid(),
  candidate_name    text not null,
  candidate_email   text,
  candidate_phone   text,
  position          text,
  experience_years  numeric,
  current_company   text,
  notes             text,
  cv_path           text,
  cv_name           text,
  cv_mime           text,
  referred_by       uuid not null references public.profiles(id),
  branch            text,
  stage             app_stage not null default 'inbox',
  claimed_by        uuid references public.profiles(id),
  claimed_at        timestamptz,
  decision_reason   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
-- add CV metadata columns if an older referrals table already existed
alter table public.referrals add column if not exists cv_name text;
alter table public.referrals add column if not exists cv_mime text;

create index if not exists referrals_stage_idx        on public.referrals(stage);
create index if not exists referrals_referred_by_idx  on public.referrals(referred_by);
create index if not exists referrals_claimed_by_idx   on public.referrals(claimed_by);

-- HR-created applications that go to a branch leader for OJE
alter table public.referrals add column if not exists initiated_by     text not null default 'bl';
alter table public.referrals add column if not exists bl_oje_pending   boolean not null default false;
alter table public.referrals add column if not exists assigned_branch  text;
alter table public.referrals add column if not exists oje_submitted_at timestamptz;
alter table public.referrals add column if not exists oje_submitted_by uuid references public.profiles(id);

-- accepted applicants sent to the onboarding app (written by the handoff-to-onboarding function)
alter table public.referrals add column if not exists onboarding_sent_at timestamptz;
alter table public.referrals add column if not exists onboarding_sent_by uuid references public.profiles(id);

-- ---------- AUDIT TRAIL ----------
create table if not exists public.referral_events (
  id           uuid primary key default gen_random_uuid(),
  referral_id  uuid not null references public.referrals(id) on delete cascade,
  actor_id     uuid references public.profiles(id),
  from_stage   app_stage,
  to_stage     app_stage,
  note         text,
  created_at   timestamptz not null default now()
);
create index if not exists referral_events_ref_idx on public.referral_events(referral_id);

-- ---------- CUSTOM FORM FIELDS (admin-defined refer form) ----------
create table if not exists public.form_fields (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  field_type  text not null default 'short_text',  -- short_text|long_text|number|dropdown|checkboxes|date|yesno
  options     jsonb not null default '[]'::jsonb,    -- choices for dropdown/checkboxes
  required    boolean not null default false,
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists form_fields_sort_idx on public.form_fields(sort_order);

-- which form a question belongs to; "key" is the stable id answers are stored under
alter table public.form_fields add column if not exists form text not null default 'extra';  -- interview|oje|extra
alter table public.form_fields add column if not exists key  text unique;

-- flexible answers to the custom fields, keyed by field id
alter table public.referrals add column if not exists answers jsonb not null default '{}'::jsonb;

-- ============================================================
-- FUNCTIONS & TRIGGERS  (create or replace = safe to re-run)
-- ============================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists trg_referrals_touch on public.referrals;
create trigger trg_referrals_touch
  before update on public.referrals
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Never trust signup metadata for role: anyone can send it.
  -- The admin-create-user function sets role/branch afterwards.
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
    new.email
  );
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- atomic claim: only one HR can ever win
create or replace function public.claim_referral(p_referral_id uuid)
returns public.referrals
language plpgsql security definer set search_path = public as $$
declare v_role user_role; v_row public.referrals;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if v_role is null or v_role not in ('hr','admin') then raise exception 'Only HR can claim referrals'; end if;

  update public.referrals
     set stage='inprocess', claimed_by=auth.uid(), claimed_at=now()
   where id=p_referral_id and stage='inbox' and claimed_by is null
  returning * into v_row;

  if v_row.id is null then raise exception 'Referral already claimed or unavailable'; end if;

  return v_row;
end; $$;

-- move stage + log it
create or replace function public.move_stage(p_referral_id uuid, p_to_stage app_stage, p_reason text default null)
returns public.referrals
language plpgsql security definer set search_path = public as $$
declare v_role user_role; v_row public.referrals;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if v_role is null or v_role not in ('hr','admin') then raise exception 'Only HR can move referrals'; end if;

  update public.referrals set stage=p_to_stage, decision_reason=coalesce(p_reason, decision_reason)
   where id=p_referral_id returning * into v_row;

  return v_row;
end; $$;

-- clear the forced-password-change flag for the current user
create or replace function public.clear_password_change_flag()
returns void language plpgsql security definer set search_path = public as $$
begin update public.profiles set must_change_password=false where id=auth.uid(); end; $$;

-- current user's role helper
create or replace function public.my_role()
returns user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.clear_bl_pending_on_final()
returns trigger language plpgsql as $$
begin
  if new.stage in ('accepted','rejected') then new.bl_oje_pending := false; end if;
  return new;
end $$;

create or replace function public.track_oje_submitted()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_role user_role;
begin
  if old.bl_oje_pending = true and new.bl_oje_pending = false then
    new.oje_submitted_at := now();
    select role into v_role from public.profiles where id = auth.uid();
    if v_role = 'bl' then new.oje_submitted_by := auth.uid(); end if;
  end if;
  return new;
end; $$;

drop trigger if exists trg_clear_bl_pending on public.referrals;
create trigger trg_clear_bl_pending before update on public.referrals
  for each row execute function public.clear_bl_pending_on_final();
drop trigger if exists trg_track_oje_submitted on public.referrals;
create trigger trg_track_oje_submitted before update on public.referrals
  for each row execute function public.track_oje_submitted();

-- every step gets a timestamped timeline entry, whichever screen caused it
create or replace function public.log_referral_step()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_from app_stage; v_note text;
begin
  if tg_op = 'INSERT' then
    v_note := case
      when new.stage = 'rejected' then 'Created, marked Not Recommended'
      when new.bl_oje_pending     then 'Created and sent to branch ' || coalesce(new.assigned_branch, '')
      else 'Created and sent to HR' end;
  else
    v_from := old.stage;
    if old.bl_oje_pending and not new.bl_oje_pending and new.stage = 'inbox' then
      v_note := 'OJE submitted, sent to HR';
    elsif old.stage is distinct from new.stage then
      v_note := case
        when new.stage = 'inprocess' and old.claimed_by is null and new.claimed_by is not null then 'Claimed'
        when new.decision_reason is distinct from old.decision_reason then new.decision_reason end;
    elsif old.answers->'hr_interview' is distinct from new.answers->'hr_interview' then
      v_note := 'HR interview feedback saved';
    else
      return null;
    end if;
  end if;
  insert into public.referral_events(referral_id, actor_id, from_stage, to_stage, note)
  values (new.id, auth.uid(), v_from, new.stage, v_note);
  return null;
end; $$;

drop trigger if exists trg_log_referral_step on public.referrals;
create trigger trg_log_referral_step after insert or update on public.referrals
  for each row execute function public.log_referral_step();

-- backfill the steps we still know the time of
insert into public.referral_events(referral_id, actor_id, to_stage, note, created_at)
select r.id, r.referred_by, 'inbox', 'Created', r.created_at from public.referrals r
 where not exists (select 1 from public.referral_events e where e.referral_id = r.id and e.from_stage is null);

insert into public.referral_events(referral_id, actor_id, from_stage, to_stage, note, created_at)
select r.id, r.oje_submitted_by, 'inbox', 'inbox', 'OJE submitted, sent to HR', r.oje_submitted_at
  from public.referrals r
 where r.oje_submitted_at is not null and r.oje_submitted_by is not null and r.initiated_by = 'hr'
   and r.decision_reason is distinct from 'No Show'  -- those are stamped too, but nothing was submitted
   and not exists (select 1 from public.referral_events e
                   where e.referral_id = r.id and e.note = 'OJE submitted, sent to HR');

-- signed-in users only
revoke execute on function public.claim_referral(uuid)                from public, anon;
revoke execute on function public.move_stage(uuid, app_stage, text)   from public, anon;
revoke execute on function public.clear_password_change_flag()        from public, anon;
grant  execute on function public.claim_referral(uuid)                to authenticated;
grant  execute on function public.move_stage(uuid, app_stage, text)   to authenticated;
grant  execute on function public.clear_password_change_flag()        to authenticated;

-- ============================================================
-- ROW LEVEL SECURITY  (drop-if-exists makes policies re-runnable)
-- ============================================================
alter table public.profiles        enable row level security;
alter table public.referrals       enable row level security;
alter table public.referral_events enable row level security;
alter table public.form_fields     enable row level security;

drop policy if exists "anyone authed reads fields" on public.form_fields;
create policy "anyone authed reads fields" on public.form_fields for select to authenticated
  using ( true );

drop policy if exists "admin writes fields" on public.form_fields;
drop policy if exists "hr and admin write fields" on public.form_fields;
create policy "hr and admin write fields" on public.form_fields for all
  using ( public.my_role() in ('hr','admin') )
  with check ( public.my_role() in ('hr','admin') );

drop policy if exists "read own or admin reads all" on public.profiles;
create policy "read own or admin reads all" on public.profiles for select
  using ( id = auth.uid() or public.my_role() in ('hr','admin') );

-- Admin only: users must not be able to change their own role or branch.
drop policy if exists "update own profile" on public.profiles;
drop policy if exists "admin updates profiles" on public.profiles;
create policy "admin updates profiles" on public.profiles for update
  using ( public.my_role() = 'admin' );

-- old policy names from earlier versions of this file
drop policy if exists "select referrals by role" on public.referrals;
drop policy if exists "bl insert own referrals"  on public.referrals;
drop policy if exists "admin update referrals"   on public.referrals;

drop policy if exists "referrals: hr/admin see all" on public.referrals;
create policy "referrals: hr/admin see all" on public.referrals for select
  using ( public.my_role() in ('hr','admin') );

drop policy if exists "referrals: bl sees own" on public.referrals;
create policy "referrals: bl sees own" on public.referrals for select
  using ( public.my_role() = 'bl' and initiated_by = 'bl' and referred_by = auth.uid() );

drop policy if exists "referrals: bl sees hr inbox" on public.referrals;
create policy "referrals: bl sees hr inbox" on public.referrals for select
  using ( public.my_role() = 'bl' and initiated_by = 'hr'
    and lower(assigned_branch) = lower((select branch from public.profiles where id = auth.uid())) );

drop policy if exists "referrals: bl insert" on public.referrals;
create policy "referrals: bl insert" on public.referrals for insert
  with check ( referred_by = auth.uid() and (
    public.my_role() in ('hr','admin')
    or (public.my_role() = 'bl' and stage = 'inbox' and initiated_by = 'bl'
        and claimed_by is null and not bl_oje_pending)
    -- OL: send to one of their own branches. Reuses initiated_by='hr' (= "sent to a
    -- branch for OJE") so the BL inbox and HR screens need no second path.
    or (public.my_role()::text = 'ol' and stage = 'inbox' and initiated_by = 'hr'
        and claimed_by is null and bl_oje_pending and branch = assigned_branch
        and assigned_branch = any ((select branches from public.profiles where id = auth.uid())::text[]))
  ));

drop policy if exists "referrals: ol sees own" on public.referrals;
create policy "referrals: ol sees own" on public.referrals for select
  using ( public.my_role()::text = 'ol' and referred_by = auth.uid() );

drop policy if exists "referrals: bl updates oje" on public.referrals;
create policy "referrals: bl updates oje" on public.referrals for update
  using ( public.my_role() = 'bl' and initiated_by = 'hr' and bl_oje_pending
    and lower(assigned_branch) = lower((select branch from public.profiles where id = auth.uid())) )
  with check ( public.my_role() = 'bl' and initiated_by = 'hr' and stage in ('inbox','rejected')
    and lower(assigned_branch) = lower((select branch from public.profiles where id = auth.uid())) );

drop policy if exists "referrals: hr/admin update" on public.referrals;
create policy "referrals: hr/admin update" on public.referrals for update
  using ( public.my_role() in ('hr','admin') and stage not in ('accepted','rejected') );

drop policy if exists "referrals: admin delete" on public.referrals;
create policy "referrals: admin delete" on public.referrals for delete
  using ( public.my_role() = 'admin' );

-- visible if you can see the referral (the subquery is itself RLS-filtered)
drop policy if exists "select events by role" on public.referral_events;
create policy "select events by role" on public.referral_events for select
  using ( exists (select 1 from public.referrals r where r.id = referral_id) );

drop policy if exists "bl logs no show" on public.referral_events;

-- ============================================================
-- STORAGE BUCKET for CVs
-- ============================================================
insert into storage.buckets (id, name, public)
values ('cvs', 'cvs', false)
on conflict (id) do nothing;

drop policy if exists "authenticated upload cvs" on storage.objects;
create policy "authenticated upload cvs" on storage.objects for insert to authenticated
  with check ( bucket_id = 'cvs' );

drop policy if exists "read cvs by role" on storage.objects;
create policy "read cvs by role" on storage.objects for select to authenticated
  using ( bucket_id = 'cvs' and (
    public.my_role() in ('hr','admin')
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.referrals r where r.cv_path = objects.name)
  ));

-- ---------- the OJE and Interview questions (editable by HR/admin) ----------
-- Seeded once, so fields you delete don't come back when this file is re-run.
insert into public.form_fields (form, key, label, field_type, options, required, sort_order)
select * from (values
  ('interview', 'iv_contact', 'Contact #', 'short_text', '[]'::jsonb, true, 1),
  ('interview', 'iv_grooming', 'Grooming', 'rating', '[]'::jsonb, true, 2),
  ('interview', 'iv_interpersonal', 'Interpersonal Savvy', 'rating', '[]'::jsonb, true, 3),
  ('interview', 'iv_integrity', 'Integrity and Trust', 'rating', '[]'::jsonb, true, 4),
  ('interview', 'iv_growth_mindset', 'Growth Mindset (HDNA)', 'rating', '[]'::jsonb, true, 5),
  ('interview', 'iv_customer', 'Customer Centricity (HDNA)', 'rating', '[]'::jsonb, true, 6),
  ('interview', 'iv_section', 'Section', 'short_text', '[]'::jsonb, true, 7),
  ('interview', 'iv_employment_type', 'Full Time / Part Time', 'dropdown', '["Full Time","Part Time"]'::jsonb, true, 8),
  ('interview', 'iv_recommended_branch', 'Recommended Branch', 'dropdown', '["Phase 6","CC","Bahria Town","Cloud Kitchen","Valencia","Johar Town","Emporium"]'::jsonb, true, 9),
  ('interview', 'iv_position', 'Position', 'dropdown', '["Crew","Delivery Boy","Helper","Shift Manager"]'::jsonb, true, 10),
  ('interview', 'iv_education', 'Education', 'dropdown', '["Under Matric","Matric","Inter","Bachelor","Masters"]'::jsonb, true, 11),
  ('interview', 'iv_comments', 'Comments', 'long_text', '[]'::jsonb, true, 12),
  ('interview', 'iv_additional', 'Additional Remarks', 'long_text', '[]'::jsonb, true, 13),
  ('oje', 'oje_date', 'Date of OJE', 'date', '[]'::jsonb, true, 1),
  ('oje', 'oje_designation', 'Designation', 'dropdown', '["Crew (9 Hours)","Crew (6 Hours)","Delivery Rider (9 Hours)","Delivery Rider (6 Hours)"]'::jsonb, true, 2),
  ('oje', 'oje_branch', 'Branch', 'dropdown', '["Phase 6","CC","Bahria Town","Cloud Kitchen","Valencia","Johar Town","Emporium"]'::jsonb, true, 3),
  ('oje', 'oje_grasp', 'The crew member was able to grasp things quickly and learn', 'rating', '[]'::jsonb, true, 4),
  ('oje', 'oje_energy', 'The crew member was able to show energy and enthusiasm for the job', 'rating', '[]'::jsonb, true, 5),
  ('oje', 'oje_hygiene', 'The individual had good personal hygiene', 'rating', '[]'::jsonb, true, 6),
  ('oje', 'oje_listening', 'The individual had good listening skills', 'rating', '[]'::jsonb, true, 7),
  ('oje', 'oje_patience', 'The individual had patience to learn', 'rating', '[]'::jsonb, true, 8),
  ('oje', 'oje_teamwork', 'The individual interacted well with other team members and management', 'rating', '[]'::jsonb, true, 9),
  ('oje', 'oje_willingness', 'The individual showed good willingness to improve themselves and their performance', 'rating', '[]'::jsonb, true, 10),
  ('oje', 'oje_comments', 'Comments', 'long_text', '[]'::jsonb, true, 11),
  ('oje', 'oje_email', 'Email Address', 'short_text', '[]'::jsonb, true, 12)
) as v(form, key, label, field_type, options, required, sort_order)
where not exists (select 1 from public.form_fields where key is not null);

-- if upgrading an older DB, relax NOT NULL on now-custom columns
alter table public.referrals alter column candidate_email drop not null;
alter table public.referrals alter column position drop not null;

-- ---------- REALTIME (live inbox refresh) ----------
do $$ begin
  alter publication supabase_realtime add table public.referrals;
exception when duplicate_object then null; end $$;
