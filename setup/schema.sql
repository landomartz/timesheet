-- CrewSheet office database. Paste into Supabase > SQL Editor > Run (once).
-- Every table is read-only to the app. All writes go through the functions
-- below, which check who is asking.

create table public.companies (
  id     uuid primary key default gen_random_uuid(),
  name   text not null,
  active boolean not null default true  -- set to false to stop new submissions
);
create table public.invite_codes (
  company_id uuid not null references public.companies on delete cascade,
  role       text not null check (role in ('foreman','office')),
  code       text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  primary key (company_id, role)
);
create table public.members (
  user_id    uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  role       text not null check (role in ('foreman','office')),
  name       text not null check (length(trim(name)) between 1 and 80)
);
create table public.submissions (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies on delete cascade,
  foreman_id   uuid not null,  -- kept after the person leaves, for the records
  foreman_name text not null,
  week_ending  date not null check (extract(dow from week_ending) = 3),
  data         jsonb not null,
  status       text not null default 'submitted' check (status in ('submitted','approved')),
  submitted_at timestamptz not null default now(),
  approved_at  timestamptz,
  approved_by  text,
  unique (company_id, foreman_id, week_ending)
);
create index on public.submissions (company_id, week_ending);

create function public.my_company() returns uuid language sql stable security definer set search_path = '' as
$$ select company_id from public.members where user_id = auth.uid() $$;
create function public.is_office() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where user_id = auth.uid() and role = 'office') $$;

alter table public.companies    enable row level security;
alter table public.invite_codes enable row level security;
alter table public.members      enable row level security;
alter table public.submissions  enable row level security;

create policy "own company" on public.companies for select to authenticated
  using (id = public.my_company());
create policy "office sees codes" on public.invite_codes for select to authenticated
  using (company_id = public.my_company() and public.is_office());
create policy "self, or office sees team" on public.members for select to authenticated
  using (user_id = auth.uid() or (company_id = public.my_company() and public.is_office()));
create policy "own sheets, or office sees all" on public.submissions for select to authenticated
  using (company_id = public.my_company() and (foreman_id = auth.uid() or public.is_office()));

create function public.join_company(p_code text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.invite_codes;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  select * into c from public.invite_codes where code = upper(trim(p_code));
  if not found then raise exception 'That company code is not valid'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'This account already belongs to a company'; end if;
  insert into public.members (user_id, company_id, role, name) values (auth.uid(), c.company_id, c.role, trim(p_name));
end $$;

create function public.submit_week(p_week date, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select * into m from public.members where user_id = auth.uid();
  if not found then raise exception 'Join your company first'; end if;
  if not (select active from public.companies where id = m.company_id) then
    raise exception 'The company subscription is paused. Your hours are still saved on this phone.'; end if;
  if jsonb_typeof(p_data->'workers') is distinct from 'array' or length(p_data::text) > 500000 then
    raise exception 'The timesheet could not be read'; end if;
  insert into public.submissions as s (company_id, foreman_id, foreman_name, week_ending, data)
  values (m.company_id, m.user_id, m.name, p_week, p_data)
  on conflict (company_id, foreman_id, week_ending) do update
    set data = excluded.data, foreman_name = excluded.foreman_name, submitted_at = now()
    where s.status = 'submitted';
  if not found then raise exception 'The office already approved this week. Ask them to reopen it.'; end if;
end $$;

-- p_seen is the submitted_at the office was looking at, so nobody approves
-- hours that the foreman changed in the meantime.
create function public.set_approved(p_id uuid, p_approved boolean, p_seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_office() then raise exception 'Only the office can approve'; end if;
  update public.submissions set
    status      = case when p_approved then 'approved' else 'submitted' end,
    approved_at = case when p_approved then now() end,
    approved_by = case when p_approved then (select name from public.members where user_id = auth.uid()) end
  where id = p_id and company_id = public.my_company() and submitted_at = p_seen;
  if not found then raise exception 'The foreman changed these hours. Reload and check again.'; end if;
end $$;

create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_office() then raise exception 'Only the office can remove people'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  delete from public.members where user_id = p_user and company_id = public.my_company();
  -- the old code stops working, so they can't rejoin with it
  update public.invite_codes set code = upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))
    where company_id = public.my_company();
end $$;

revoke all on public.companies, public.invite_codes, public.members, public.submissions from anon, authenticated;
grant select on public.companies, public.invite_codes, public.members, public.submissions to authenticated;
revoke execute on function public.my_company(), public.is_office(), public.join_company(text,text),
  public.submit_week(date,jsonb), public.set_approved(uuid,boolean,timestamptz), public.remove_member(uuid) from public, anon;
grant execute on function public.my_company(), public.is_office(), public.join_company(text,text),
  public.submit_week(date,jsonb), public.set_approved(uuid,boolean,timestamptz), public.remove_member(uuid) to authenticated;

-- ─── CREW CLOCK ───────────────────────────────────────────────
-- Workers have no account: each one gets a personal link with a long random
-- token. The time is always the server's, never the phone's. Only the distance
-- to the job is kept, not where the person was.
create table public.sites (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  foreman_id uuid not null,
  name       text not null check (length(trim(name)) between 1 and 80),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  radius_ft  int not null check (radius_ft between 100 and 5280),
  active     boolean not null default true
);
create table public.workers (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  foreman_id uuid not null,
  name       text not null check (length(trim(name)) between 1 and 80),
  token      text not null unique default replace(gen_random_uuid()::text,'-',''),
  created_at timestamptz not null default now(),
  active     boolean not null default true
);
create table public.shifts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies on delete cascade,
  foreman_id  uuid not null,
  worker_id   uuid not null references public.workers on delete cascade,
  worker_name text not null,
  site_name   text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  in_place    text not null,  -- here, unsure, far, none (no location), nosite, foreman (typed by the foreman)
  in_ft       int,
  out_place   text,
  out_ft      int,
  out_site    text,         -- the place where they clocked out, when it is a saved one
  in_note     text,         -- where the worker says they were, away from the job
  out_note    text,
  moves       jsonb not null default '[]',  -- changes of job in the day: left_at, arrived_at, site, place, ft, note
  parts       jsonb,        -- approved hours of each job, when there was more than one
  hours       numeric(5,2) check (hours between 0 and 24),  -- set when the foreman approves
  approved_by text,
  approved_at timestamptz
);
-- Start and finish of work: the usual ones (day is null) and changes for single
-- days. The start is used to suggest the hours, and both to see who was late or
-- left early. The real clock times are never changed.
create table public.starts (
  company_id uuid not null references public.companies on delete cascade,
  foreman_id uuid not null,
  day        date,
  at         time,
  finish     time,
  unique nulls not distinct (foreman_id, day)
);
create index on public.shifts (foreman_id, started_at);
create index on public.shifts (worker_id, started_at);
alter table public.sites   enable row level security;
alter table public.workers enable row level security;
alter table public.shifts  enable row level security;
alter table public.starts  enable row level security;
create policy "own starts" on public.starts  for select to authenticated using (foreman_id = auth.uid() and company_id = public.my_company());
create policy "own sites"  on public.sites   for select to authenticated using (foreman_id = auth.uid() and company_id = public.my_company());
create policy "own crew"   on public.workers for select to authenticated using (foreman_id = auth.uid() and company_id = public.my_company());
create policy "own shifts" on public.shifts  for select to authenticated using (foreman_id = auth.uid() and company_id = public.my_company());

create function public.clock_worker(p_token text) returns public.workers
language plpgsql security definer set search_path = '' as $$
declare w public.workers;
begin
  -- the lock makes two quick taps wait for each other
  select * into w from public.workers where token = p_token and active for update;
  if not found then raise exception 'This link no longer works. Ask your foreman for a new one.'; end if;
  return w;
end $$;

-- A shift left open more than 16 hours is a forgotten clock out: the foreman
-- fixes it, and the worker can clock in again.
create function public.clock_status(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w public.workers := public.clock_worker(p_token);
begin
  return jsonb_build_object(
    'name', w.name, 'now', now(),
    'company', (select name from public.companies where id = w.company_id),
    'open', (select to_jsonb(s) from (select started_at, site_name, in_place, in_ft, moves from public.shifts
       where worker_id = w.id and ended_at is null and hours is null and started_at > now() - interval '16 hours'
       order by started_at desc limit 1) s),
    'recent', coalesce((select jsonb_agg(to_jsonb(s)) from (select started_at, ended_at, site_name, hours, in_place, out_place, in_ft, out_ft, moves from public.shifts
       where worker_id = w.id and started_at > now() - interval '8 days' order by started_at desc limit 20) s), '[]'));
end $$;

-- Compares a tap with the foreman's saved places
create function public.clock_place(w public.workers, p_lat float8, p_lng float8, p_acc_ft float8, out site text, out place text, out ft int)
language plpgsql stable security definer set search_path = '' as $$
declare s record;
begin
  place := 'none';
  if p_lat between -90 and 90 and p_lng between -180 and 180 then
    select x.name, x.radius_ft, x.d into s from (
      select name, radius_ft, 2 * 20902231 * asin(least(1, sqrt(
        sin(radians(lat - p_lat) / 2) ^ 2 + cos(radians(lat)) * cos(radians(p_lat)) * sin(radians(lng - p_lng) / 2) ^ 2))) as d
      from public.sites where foreman_id = w.foreman_id and company_id = w.company_id and active) x
      order by x.d - x.radius_ft limit 1;
    if s.name is null then place := 'nosite';
    else
      ft := round(s.d);
      place := case when s.d <= s.radius_ft and coalesce(p_acc_ft, 0) <= 1000 then 'here'
                    when s.d - greatest(coalesce(p_acc_ft, 0), 0) <= s.radius_ft then 'unsure' else 'far' end;
      if place <> 'far' then site := s.name; end if;
    end if;
  end if;
end $$;

-- p_step: 'in', 'out', 'leave' (driving to another job, the time keeps
-- counting) or 'arrive'
create function public.clock_punch(p_token text, p_step text, p_lat float8 default null, p_lng float8 default null, p_acc_ft float8 default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.workers := public.clock_worker(p_token); o public.shifts; p record; driving boolean;
begin
  if not (select active from public.companies where id = w.company_id) then
    raise exception 'The company account is paused. Tell your foreman your hours.'; end if;
  select * into o from public.shifts where worker_id = w.id and ended_at is null and hours is null
    and started_at > now() - interval '16 hours' order by started_at desc limit 1;
  -- a repeated tap changes nothing
  driving := coalesce(jsonb_array_length(o.moves) > 0 and not (o.moves -> -1) ? 'arrived_at', false);
  if p_step not in ('in','out','leave','arrive') then raise exception 'Something went wrong'; end if;
  if (p_step = 'in') = (o.id is not null) or (p_step = 'leave' and driving) or (p_step = 'arrive' and not driving) then
    return public.clock_status(p_token); end if;

  select * into p from public.clock_place(w, p_lat, p_lng, p_acc_ft);
  if p_step = 'in' then
    insert into public.shifts (company_id, foreman_id, worker_id, worker_name, site_name, in_place, in_ft)
    values (w.company_id, w.foreman_id, w.id, w.name, p.site, p.place, p.ft);
  elsif p_step = 'out' then
    update public.shifts set ended_at = now(), out_place = p.place, out_ft = p.ft, out_site = p.site,
      site_name = case when moves = '[]' then coalesce(site_name, p.site) else site_name end where id = o.id;
  elsif p_step = 'leave' then
    if jsonb_array_length(o.moves) >= 8 then raise exception 'Too many job changes today. Tell your foreman.'; end if;
    update public.shifts set moves = moves || jsonb_build_object('left_at', now()) where id = o.id;
  else
    update public.shifts set moves = jsonb_set(moves, '{-1}', (moves -> -1) || jsonb_build_object('arrived_at', now(), 'site', p.site, 'place', p.place, 'ft', p.ft)) where id = o.id;
  end if;
  return public.clock_status(p_token);
end $$;

-- Where the last tap was made, for people away from the job (store, office...)
create function public.clock_note(p_token text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w public.workers := public.clock_worker(p_token); s public.shifts; n text := nullif(left(trim(p_note), 60), '');
begin
  select * into s from public.shifts where worker_id = w.id and hours is null order by coalesce(ended_at, started_at) desc limit 1;
  if s.id is null or coalesce(s.ended_at, (s.moves -> -1 ->> 'arrived_at')::timestamptz, s.started_at) < now() - interval '2 hours' then raise exception 'These hours changed. Check them again.'; end if;
  if s.ended_at is null and jsonb_array_length(s.moves) > 0 then
    update public.shifts set moves = jsonb_set(moves, '{-1,note}', coalesce(to_jsonb(n), 'null')) where id = s.id;
  elsif s.ended_at is null then update public.shifts set in_note = n where id = s.id;
  else update public.shifts set out_note = n where id = s.id; end if;
  return public.clock_status(p_token);
end $$;

create function public.need_company() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_company() is null then raise exception 'Join your company first'; end if;
  return public.my_company();
end $$;
create function public.add_worker(p_name text) returns void language sql security definer set search_path = '' as
$$ insert into public.workers (company_id, foreman_id, name) values (public.need_company(), auth.uid(), trim(p_name)) $$;
create function public.new_link(p_id uuid) returns void language sql security definer set search_path = '' as
$$ update public.workers set token = default where id = p_id and foreman_id = auth.uid() and company_id = public.need_company() $$;
create function public.drop_worker(p_id uuid) returns void language sql security definer set search_path = '' as
$$ update public.workers set active = false where id = p_id and foreman_id = auth.uid() and company_id = public.need_company() $$;
create function public.add_site(p_name text, p_lat float8, p_lng float8, p_radius int) returns void language sql security definer set search_path = '' as
$$ insert into public.sites (company_id, foreman_id, name, lat, lng, radius_ft) values (public.need_company(), auth.uid(), trim(p_name), p_lat, p_lng, p_radius) $$;
create function public.drop_site(p_id uuid) returns void language sql security definer set search_path = '' as
$$ update public.sites set active = false where id = p_id and foreman_id = auth.uid() and company_id = public.need_company() $$;
create function public.set_start(p_day date, p_at time, p_finish time default null) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := public.need_company();
begin
  if p_at is null and p_finish is null then delete from public.starts where foreman_id = auth.uid() and day is not distinct from p_day;
  else insert into public.starts (company_id, foreman_id, day, at, finish) values (c, auth.uid(), p_day, p_at, p_finish)
    on conflict (foreman_id, day) do update set at = excluded.at, finish = excluded.finish, company_id = excluded.company_id; end if;
end $$;
-- For people who forgot. The foreman can add a whole shift or a missing clock
-- out, always marked as typed by the foreman, but not change a worker's own taps.
create function public.add_shift(p_worker uuid, p_start timestamptz, p_end timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare w public.workers;
begin
  select * into w from public.workers where id = p_worker and active and foreman_id = auth.uid() and company_id = public.need_company() for update;
  if not found then raise exception 'Something went wrong'; end if;
  if p_start is null or p_start > now() or p_end > now() + interval '5 minutes' or p_end <= p_start or coalesce(p_end, now()) - p_start > interval '16 hours' then
    raise exception 'Check the times'; end if;
  if exists (select 1 from public.shifts where worker_id = w.id and started_at < coalesce(p_end, now())
      and coalesce(ended_at, case when hours is null then least(now(), started_at + interval '16 hours') end, started_at + interval '1 second') > p_start) then
    raise exception 'This person already has hours at that time'; end if;
  insert into public.shifts (company_id, foreman_id, worker_id, worker_name, started_at, ended_at, in_place, out_place)
  values (w.company_id, w.foreman_id, w.id, w.name, p_start, p_end, 'foreman', case when p_end is not null then 'foreman' end);
end $$;
create function public.end_shift(p_id uuid, p_end timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.shifts;
begin
  select * into s from public.shifts where id = p_id and foreman_id = auth.uid() and company_id = public.need_company() for update;
  if not found or s.ended_at is not null or s.hours is not null then raise exception 'These hours changed. Check them again.'; end if;
  if p_end is null or p_end <= s.started_at or p_end > now() + interval '5 minutes' or p_end - s.started_at > interval '16 hours' then raise exception 'Check the times'; end if;
  update public.shifts set ended_at = p_end, out_place = 'foreman' where id = p_id;
end $$;
-- p_hours null undoes the approval. p_seen is the clock out the foreman was looking at.
-- p_parts splits the hours: [{"job": "A", "hours": 5}, ...]
create function public.review_shift(p_id uuid, p_hours numeric, p_seen timestamptz, p_parts jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_parts is not null and (jsonb_typeof(p_parts) <> 'array' or length(p_parts::text) > 5000
      or exists (select 1 from jsonb_to_recordset(p_parts) as x(job text, hours numeric) where hours is null or hours < 0 or length(coalesce(job,'')) > 80)
      or abs((select coalesce(sum(hours), 0) from jsonb_to_recordset(p_parts) as x(job text, hours numeric)) - p_hours) > 0.01) then
    raise exception 'Something went wrong'; end if;
  update public.shifts set hours = p_hours, parts = case when p_hours is not null then p_parts end, approved_at = case when p_hours is not null then now() end,
    approved_by = case when p_hours is not null then (select name from public.members where user_id = auth.uid()) end
  where id = p_id and foreman_id = auth.uid() and company_id = public.need_company() and ended_at is not distinct from p_seen;
  if not found then raise exception 'These hours changed. Check them again.'; end if;
end $$;

revoke all on public.sites, public.workers, public.shifts, public.starts from anon, authenticated;
grant select on public.sites, public.workers, public.shifts, public.starts to authenticated;
revoke execute on function public.clock_worker(text), public.clock_place(public.workers,float8,float8,float8), public.need_company(), public.clock_status(text), public.clock_punch(text,text,float8,float8,float8), public.clock_note(text,text),
  public.add_worker(text), public.new_link(uuid), public.drop_worker(uuid), public.add_site(text,float8,float8,int), public.drop_site(uuid),
  public.set_start(date,time,time), public.add_shift(uuid,timestamptz,timestamptz), public.end_shift(uuid,timestamptz),
  public.review_shift(uuid,numeric,timestamptz,jsonb) from public, anon, authenticated;
grant execute on function public.clock_status(text), public.clock_punch(text,text,float8,float8,float8), public.clock_note(text,text) to anon, authenticated;
grant execute on function public.add_worker(text), public.new_link(uuid), public.drop_worker(uuid), public.add_site(text,float8,float8,int),
  public.set_start(date,time,time), public.add_shift(uuid,timestamptz,timestamptz), public.end_shift(uuid,timestamptz),
  public.drop_site(uuid), public.review_shift(uuid,numeric,timestamptz,jsonb) to authenticated;

-- Your first company. Change the name; the result shows the two codes to share.
with c as (insert into public.companies (name) values ('My Company') returning id)
insert into public.invite_codes (company_id, role) select id, r from c, unnest(array['foreman','office']) r
returning role, code;
