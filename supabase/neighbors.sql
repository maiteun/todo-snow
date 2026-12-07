-- =========================================================
-- todo snow · 이웃 숲 구경 (Supabase)
-- Supabase 대시보드 → SQL Editor → 새 쿼리에 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
-- 숲 멤버가 🌲 창에서 "이웃에게 우리 숲 보여주기"를 켠 숲만 구경할 수 있어요.
-- 보이는 것: 숲 이름, 눈사람(이름표·색·레벨·끝낸 개수·옷·집 꾸미기), 트리에 칠한 자국
-- 안 보이는 것: todo 제목, 한마디, 채팅·댓글, 초대 코드
-- =========================================================

alter table public.forests add column if not exists is_public boolean not null default false;
-- 새로 만드는 숲은 기본으로 이웃에게 공개 (🌲 창에서 끌 수 있어요)
alter table public.forests alter column is_public set default true;
-- 이미 있는 숲도 한꺼번에 켜려면 아래 줄의 -- 를 지우고 실행하세요 (각 숲 사람들에게 미리 알려 주세요)
-- update public.forests set is_public = true where not is_public;

-- 이웃 공개 켜고 끄기 (그 숲 멤버만)
create or replace function public.set_forest_public(p_forest uuid, p_public boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(p_forest) then raise exception 'NOT_MEMBER'; end if;
  update forests set is_public = p_public where id = p_forest;
  return p_public;
end $$;

-- 우리 숲이 공개 중인지 (그 숲 멤버만)
create or replace function public.forest_is_public(p_forest uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select f.is_public from forests f where f.id = p_forest and public.is_member(p_forest);
$$;

-- 공개된 이웃 숲 목록 (무작위 30개)
create or replace function public.list_public_forests()
returns table (id uuid, name text, members int) language sql security definer stable set search_path = public as $$
  select f.id, f.name, (select count(*)::int from members m where m.forest_id = f.id)
  from forests f
  where f.is_public and exists (select 1 from members m where m.forest_id = f.id)
  order by random() limit 30;
$$;

-- 이웃 숲 구경: 공개된 숲만, 보여도 되는 것만
create or replace function public.peek_forest(p_forest uuid)
returns json language plpgsql security definer stable set search_path = public as $$
declare r json;
begin
  if not exists (select 1 from forests where id = p_forest and is_public) then raise exception 'NOT_PUBLIC'; end if;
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

grant execute on function public.set_forest_public(uuid, boolean) to authenticated;
grant execute on function public.forest_is_public(uuid) to authenticated;
grant execute on function public.list_public_forests() to authenticated;
grant execute on function public.peek_forest(uuid) to authenticated;
