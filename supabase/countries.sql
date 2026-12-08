-- =========================================================
-- todo snow · 나라 (Supabase)
-- Supabase → SQL Editor → 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
--
-- 나라 = 서로 완전히 안 보이는 큰 묶음. 숲은 꼭 한 나라에 속해요.
--  · 지금까지 만든 숲·사람은 모두 "flitto" 나라로 들어가요
--  · 사람은 처음 들어간 숲의 나라 사람이 돼요 (초대 코드로 들어가면 자동)
--  · 숲을 새로 만들 때 아직 나라가 없으면 "나라 코드"가 필요해요
--  · 다른 나라 숲은 초대 코드를 알아도 못 들어가고, 이웃 숲 목록에도 안 보여요
--  · 나라 만들기 / 나라 옮겨 다니기는 관리자(admins)만
--
-- ⚠️ 맨 아래 "관리자 등록" 부분에 앱에서 복사한 내 ID를 넣고 한 번 더 실행하세요
-- =========================================================

create table if not exists public.countries (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  code       text unique not null,          -- 나라 코드 (친구에게 주는 코드)
  created_at timestamptz not null default now()
);
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  country_id uuid references public.countries(id),
  updated_at timestamptz not null default now()
);
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade
);
alter table public.countries enable row level security;
alter table public.profiles  enable row level security;
alter table public.admins    enable row level security;
-- 정책 없음 = 앱에서 직접 읽고 쓸 수 없어요. 아래 함수로만.

alter table public.forests add column if not exists country_id uuid references public.countries(id);

-- ---- 지금까지의 숲과 사람을 전부 flitto 나라로 ----
insert into public.countries (name, code) select 'flitto', 'FLITTO-' || upper(substr(md5(gen_random_uuid()::text), 1, 5))
  where not exists (select 1 from public.countries where name = 'flitto');
update public.forests set country_id = (select id from public.countries where name = 'flitto') where country_id is null;
insert into public.profiles (user_id, country_id)
  select distinct m.user_id, (select id from public.countries where name = 'flitto') from public.members m
  on conflict (user_id) do nothing;

-- ---- 도우미 ----
create or replace function public.my_country() returns uuid
language sql security definer stable set search_path = public as $$ select country_id from profiles where user_id = auth.uid(); $$;
create or replace function public.am_admin() returns boolean
language sql security definer stable set search_path = public as $$ select exists (select 1 from admins where user_id = auth.uid()); $$;
create or replace function public.set_country_if_none(p_country uuid) returns void
language sql security definer set search_path = public as $$
  insert into profiles (user_id, country_id) values (auth.uid(), p_country)
  on conflict (user_id) do update set country_id = coalesce(profiles.country_id, excluded.country_id), updated_at = now();
$$;

-- ---- 숲 만들기: 내 나라 안에. 나라가 없으면 나라 코드로 ----
drop function if exists public.create_forest(text, text, text);
create or replace function public.create_forest(p_name text, p_nickname text, p_color text default '#d8433f', p_country_code text default null)
returns table (forest_id uuid, code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_code text; v_id uuid; v_country uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_country := public.my_country();
  if v_country is null and nullif(trim(coalesce(p_country_code, '')), '') is not null then
    select c.id into v_country from countries c where c.code = upper(trim(p_country_code));
    if v_country is null then raise exception 'NO_COUNTRY_CODE'; end if;
    perform public.set_country_if_none(v_country);
  end if;
  if v_country is null then raise exception 'NO_COUNTRY'; end if;
  loop
    v_code := 'SNOW-' || upper(substr(md5(gen_random_uuid()::text), 1, 5));
    exit when not exists (select 1 from forests f where f.code = v_code);
  end loop;
  insert into forests (code, name, created_by, country_id) values (v_code, coalesce(nullif(trim(p_name), ''), '우리 숲'), auth.uid(), v_country)
    returning id into v_id;
  insert into members (forest_id, user_id, nickname, color) values (v_id, auth.uid(), left(p_nickname, 20), p_color);
  return query select v_id, v_code;
end $$;

-- ---- 초대 코드로 들어가기: 다른 나라 숲은 "없는 숲"처럼 (관리자는 어디든) ----
create or replace function public.join_forest(p_code text, p_nickname text, p_color text default '#3f7fe8')
returns table (forest_id uuid, name text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_id uuid; v_name text; v_country uuid; v_mine uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  select f.id, f.name, f.country_id into v_id, v_name, v_country from forests f where f.code = upper(trim(p_code));
  if v_id is null then raise exception 'NO_FOREST'; end if;
  v_mine := public.my_country();
  if v_mine is not null and v_country is distinct from v_mine and not public.am_admin() then raise exception 'NO_FOREST'; end if;
  if v_mine is null then perform public.set_country_if_none(v_country); end if;
  insert into members (forest_id, user_id, nickname, color) values (v_id, auth.uid(), left(p_nickname, 20), p_color)
    on conflict on constraint members_pkey do update set nickname = excluded.nickname;
  return query select v_id, v_name;
end $$;

-- ---- 이웃 숲: 내 나라 안에서만 ----
create or replace function public.list_public_forests()
returns table (id uuid, name text, members int) language sql security definer stable set search_path = public as $$
  select f.id, f.name, (select count(*)::int from members m where m.forest_id = f.id)
  from forests f
  where f.is_public and f.country_id = public.my_country() and exists (select 1 from members m where m.forest_id = f.id)
  order by random() limit 30;
$$;
create or replace function public.peek_forest(p_forest uuid)
returns json language plpgsql security definer stable set search_path = public as $$
declare r json;
begin
  if not exists (select 1 from forests where id = p_forest and is_public and country_id = public.my_country()) then raise exception 'NOT_PUBLIC'; end if;
  select json_build_object(
    'name', f.name,
    'members', coalesce((select json_agg(json_build_object('nickname', m.nickname, 'color', m.color, 'level', m.level, 'done_count', m.done_count,
                  'coverage', m.coverage, 'look', m.tree -> 'look', 'home', m.tree -> 'home') order by m.joined_at)
                from members m where m.forest_id = p_forest), '[]'::json),
    'paints', coalesce((select json_agg(e.payload order by e.id)
                from (select id, payload from events where forest_id = p_forest and kind = 'paint' order by id desc limit 900) e), '[]'::json))
  into r from forests f where f.id = p_forest;
  return r;
end $$;

-- ---- 내 숲들이 어느 나라인지 (관리자 화면에서 숲 탭을 나라별로 보여줄 때) ----
create or replace function public.my_forest_countries()
returns table (forest_id uuid, country_id uuid) language sql security definer stable set search_path = public as $$
  select f.id, f.country_id from forests f join members m on m.forest_id = f.id and m.user_id = auth.uid();
$$;

-- ---- 관리자 전용: 나라 목록 / 만들기 / 옮겨 다니기 ----
create or replace function public.admin_countries()
returns table (id uuid, name text, code text, forests int, people int, mine boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.am_admin() then raise exception 'NOT_ADMIN'; end if;
  return query select c.id, c.name, c.code,
    (select count(*)::int from forests f where f.country_id = c.id),
    (select count(*)::int from profiles p where p.country_id = c.id),
    c.id = public.my_country()
  from countries c order by c.created_at;
end $$;
create or replace function public.admin_create_country(p_name text)
returns table (id uuid, code text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_id uuid; v_code text; v_name text := left(trim(coalesce(p_name, '')), 20);
begin
  if not public.am_admin() then raise exception 'NOT_ADMIN'; end if;
  if v_name = '' then raise exception 'EMPTY_NAME'; end if;
  loop
    v_code := upper(regexp_replace(v_name, '[^A-Za-z0-9]', '', 'g'));
    v_code := coalesce(nullif(left(v_code, 8), ''), 'LAND') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5));
    exit when not exists (select 1 from countries c where c.code = v_code);
  end loop;
  insert into countries (name, code) values (v_name, v_code) returning countries.id into v_id;
  return query select v_id, v_code;
end $$;
create or replace function public.admin_move_me(p_country uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not public.am_admin() then raise exception 'NOT_ADMIN'; end if;
  if not exists (select 1 from countries where id = p_country) then raise exception 'NO_COUNTRY'; end if;
  insert into profiles (user_id, country_id) values (auth.uid(), p_country)
    on conflict (user_id) do update set country_id = excluded.country_id, updated_at = now();
  return p_country;
end $$;

grant execute on function public.my_country() to authenticated;
grant execute on function public.am_admin() to authenticated;
grant execute on function public.create_forest(text, text, text, text) to authenticated;
grant execute on function public.join_forest(text, text, text) to authenticated;
grant execute on function public.list_public_forests() to authenticated;
grant execute on function public.peek_forest(uuid) to authenticated;
grant execute on function public.my_forest_countries() to authenticated;
grant execute on function public.admin_countries() to authenticated;
grant execute on function public.admin_create_country(text) to authenticated;
grant execute on function public.admin_move_me(uuid) to authenticated;
revoke execute on function public.set_country_if_none(uuid) from public, anon, authenticated;

-- =========================================================
-- 익명 사용 통계: 기기마다 하루 한 번 "켜져 있어요" (이름·이메일·todo 내용은 없어요)
-- =========================================================
create table if not exists public.app_pings (
  device_id  text primary key,
  version    text,
  os         text,
  country    text,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  days       int not null default 1
);
alter table public.app_pings enable row level security;
create or replace function public.ping(p_device text, p_version text, p_os text)
returns void language plpgsql security definer set search_path = public as $$
declare v_country text;
begin
  if p_device is null or length(p_device) < 8 or length(p_device) > 64 then return; end if;
  select c.name into v_country from profiles p join countries c on c.id = p.country_id where p.user_id = auth.uid();
  insert into app_pings (device_id, version, os, country) values (p_device, left(p_version, 20), left(p_os, 10), v_country)
  on conflict (device_id) do update set version = excluded.version, os = excluded.os, country = coalesce(excluded.country, app_pings.country),
    days = app_pings.days + case when app_pings.last_seen::date < now()::date then 1 else 0 end, last_seen = now();
end $$;
grant execute on function public.ping(text, text, text) to anon, authenticated;

-- 통계 보기 (SQL Editor 에서):
--   select count(*) 설치, count(*) filter (where last_seen > now() - interval '1 day') 오늘, count(*) filter (where last_seen > now() - interval '7 days') 이번주 from app_pings;
--   select os, version, count(*) from app_pings group by 1, 2 order by 3 desc;
--   select coalesce(country, '(숲 없음)') 나라, count(*) from app_pings group by 1;

notify pgrst, 'reload schema';

-- =========================================================
-- 관리자 등록: 앱 💾 창 아래 "내 ID" 를 복사해서 아래 '...' 자리에 넣고, 이 줄의 -- 를 지운 뒤 실행
-- (노트북·데스크톱처럼 기기가 여러 대면 기기마다 ID 가 달라요. 각각 넣어 주세요)
-- insert into public.admins (user_id) values ('여기에-내-ID') on conflict do nothing;
-- 나라 코드 보기: select name, code from public.countries;
-- =========================================================
