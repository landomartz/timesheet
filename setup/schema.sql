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

-- Your first company. Change the name; the result shows the two codes to share.
with c as (insert into public.companies (name) values ('My Company') returning id)
insert into public.invite_codes (company_id, role) select id, r from c, unnest(array['foreman','office']) r
returning role, code;
