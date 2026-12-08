-- =========================================================
-- todo snow · 기본 세계 + FLITTO 코드 (Supabase)
-- Supabase → SQL Editor → 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
-- countries.sql 을 먼저 실행한 뒤에 실행하세요.
--
--  · flitto 숲 초대 코드는 SNOW-FLITTO-XXXXX 모양이 돼요
--    (예전 코드 SNOW-XXXXX 도 계속 들어가져요)
--  · FLITTO 코드로 들어온 사람만 flitto 나라 사람이 돼요
--  · 그 밖의 새 사람은 나라 코드를 묻지 않고 "기본 세계"에 숲을 만들어요
--  · 기본 세계 숲은 처음엔 비공개. 공개로 켠 숲끼리만 이웃 숲에서 서로 보여요
--  · 기본 세계에 있다가 FLITTO 코드로 들어오면 flitto 로 옮겨져요 (반대는 안 돼요)
-- =========================================================

alter table public.countries add column if not exists is_default boolean not null default false;
alter table public.countries add column if not exists prefix text;   -- 이 나라 숲 코드 앞에 붙는 말 (flitto → FLITTO)

-- 기본 세계 (이미 기본으로 표시한 나라가 있으면 그대로)
insert into public.countries (name, code, is_default)
  select '기본 세계', 'WORLD', true
  where not exists (select 1 from public.countries where is_default);
update public.countries set prefix = 'FLITTO' where name = 'flitto' and prefix is null;

-- 지금 flitto 숲 코드를 SNOW-FLITTO-XXXXX 로 (예전 코드는 join_forest 에서 계속 받아줘요)
update public.forests f set code = 'SNOW-' || c.prefix || '-' || substr(f.code, 6)
  from public.countries c
  where f.country_id = c.id and c.prefix is not null
    and f.code like 'SNOW-%' and f.code not like 'SNOW-' || c.prefix || '-%';

create or replace function public.default_country() returns uuid
language sql security definer stable set search_path = public as $$
  select id from countries where is_default order by created_at limit 1;
$$;

-- 코드로 숲 찾기: 지금 코드 그대로, 또는 예전 모양(SNOW-XXXXX)
create or replace function public.find_forest_by_code(p_code text) returns uuid
language sql security definer stable set search_path = public as $$
  select f.id from forests f
  left join countries c on c.id = f.country_id
  where f.code = upper(trim(p_code))
     or (c.prefix is not null and f.code = 'SNOW-' || c.prefix || '-' || substr(upper(trim(p_code)), 6) and upper(trim(p_code)) like 'SNOW-_____')
  order by (f.code = upper(trim(p_code))) desc
  limit 1;
$$;

-- ---- 숲 만들기: 나라가 없으면 기본 세계로 (나라 코드를 묻지 않아요) ----
create or replace function public.create_forest(p_name text, p_nickname text, p_color text default '#d8433f', p_country_code text default null)
returns table (forest_id uuid, code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_code text; v_id uuid; v_country uuid; v_prefix text; v_default boolean;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_country := public.my_country();
  if v_country is null and nullif(trim(coalesce(p_country_code, '')), '') is not null then
    select c.id into v_country from countries c where c.code = upper(trim(p_country_code));
    if v_country is null then raise exception 'NO_COUNTRY_CODE'; end if;
  end if;
  if v_country is null then v_country := public.default_country(); end if;
  if v_country is null then raise exception 'NO_COUNTRY'; end if;
  perform public.set_country_if_none(v_country);
  select c.prefix, c.is_default into v_prefix, v_default from countries c where c.id = v_country;
  loop
    v_code := 'SNOW-' || coalesce(v_prefix || '-', '') || upper(substr(md5(gen_random_uuid()::text), 1, 5));
    exit when public.find_forest_by_code(v_code) is null;   -- 예전 FLITTO 코드와도 안 겹치게
  end loop;
  insert into forests (code, name, created_by, country_id, is_public)
    values (v_code, coalesce(nullif(trim(p_name), ''), '우리 숲'), auth.uid(), v_country, not coalesce(v_default, false))
    returning id into v_id;
  insert into members (forest_id, user_id, nickname, color) values (v_id, auth.uid(), left(p_nickname, 20), p_color);
  return query select v_id, v_code;
end $$;

-- ---- 초대 코드로 들어가기 ----
--  · 다른 나라 숲은 "없는 숲"처럼 (관리자는 어디든)
--  · 단, 기본 세계 사람이 다른 나라(flitto) 코드로 오면 그 나라로 옮겨요
create or replace function public.join_forest(p_code text, p_nickname text, p_color text default '#3f7fe8')
returns table (forest_id uuid, name text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_id uuid; v_name text; v_country uuid; v_mine uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_id := public.find_forest_by_code(p_code);
  if v_id is null then raise exception 'NO_FOREST'; end if;
  select f.name, f.country_id into v_name, v_country from forests f where f.id = v_id;
  v_mine := public.my_country();
  if v_mine is not null and v_country is distinct from v_mine and not public.am_admin() then
    if v_mine = public.default_country() and v_country is not null then
      update profiles set country_id = v_country, updated_at = now() where user_id = auth.uid();
    else
      raise exception 'NO_FOREST';
    end if;
  end if;
  if v_mine is null then perform public.set_country_if_none(v_country); end if;
  insert into members (forest_id, user_id, nickname, color) values (v_id, auth.uid(), left(p_nickname, 20), p_color)
    on conflict on constraint members_pkey do update set nickname = excluded.nickname;
  return query select v_id, v_name;
end $$;

grant execute on function public.default_country() to authenticated;
grant execute on function public.create_forest(text, text, text, text) to authenticated;
grant execute on function public.join_forest(text, text, text) to authenticated;
revoke execute on function public.find_forest_by_code(text) from public, anon, authenticated;

notify pgrst, 'reload schema';

-- 확인: select name, code, prefix, is_default from public.countries;
--       select code, name from public.forests order by created_at desc limit 10;
-- 이미 친구용 나라를 만들어 뒀다면, 그 나라를 기본 세계로 쓰려면:
--   update public.countries set is_default = (name = '친구나라이름');
