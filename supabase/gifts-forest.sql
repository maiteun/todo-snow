-- =========================================================
-- todo snow · 선물을 놓은 숲 기억하기  ※ gifts.sql 다음에 실행하세요
-- Supabase → SQL Editor → 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
--
-- 선물 상자는 놓은 숲에만 보여요. 받는 사람이 그 숲 멤버가 아니면 받는 사람의 "내 트리" 광장에 놓여요.
-- (이 파일 전에 보낸 선물은 숲 정보가 없어서 예전처럼 모든 숲에 보여요)
-- =========================================================

alter table public.gifts add column if not exists forest_id uuid references public.forests(id) on delete set null;

drop function if exists public.send_gift(uuid, text, text, jsonb, text, text);
create or replace function public.send_gift(p_to uuid, p_message text, p_image text, p_pos jsonb, p_from_name text, p_color text default '#d8433f', p_forest uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_country uuid := public.my_country();
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_country is null or not exists (select 1 from profiles where user_id = p_to and country_id = v_country) then raise exception 'NOT_SAME_COUNTRY'; end if;
  if p_to = auth.uid() then raise exception 'SELF_GIFT'; end if;
  if p_forest is not null and not public.is_member(p_forest) then raise exception 'NOT_MEMBER'; end if;
  if (select count(*) from gifts where from_user = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'TOO_MANY_GIFTS'; end if;
  if p_image is not null and p_image !~ ('^' || auth.uid()::text || '/[A-Za-z0-9-]+\.(jpg|png|webp)$') then raise exception 'BAD_IMAGE'; end if;
  insert into gifts (country_id, from_user, from_name, to_user, message, image_path, pos, color, forest_id)
    values (v_country, auth.uid(), left(coalesce(p_from_name, ''), 20), p_to, left(coalesce(p_message, ''), 300), p_image,
            jsonb_build_object('x', coalesce((p_pos->>'x')::real, 0), 'z', coalesce((p_pos->>'z')::real, 0), 'solo', p_forest is null),
            left(coalesce(p_color, '#d8433f'), 9), p_forest)
    returning id into v_id;
  return v_id;
end $$;

-- 내 선물들 + 놓인 숲 (to_here: 받는 사람이 그 숲 멤버인지 → 아니면 받는 사람 "내 트리"에)
drop function if exists public.my_gifts();
create or replace function public.my_gifts()
returns table (id uuid, from_user uuid, from_name text, to_user uuid, to_name text, message text, image_path text, pos jsonb, color text,
               created_at timestamptz, opened_at timestamptz, forest_id uuid, forest_name text, to_here boolean)
language sql security definer stable set search_path = public as $$
  select g.id, g.from_user, g.from_name, g.to_user,
    coalesce((select m.nickname from members m where m.user_id = g.to_user order by m.updated_at desc limit 1), '친구'),
    g.message, g.image_path, g.pos, g.color, g.created_at, g.opened_at, g.forest_id,
    (select f.name from forests f where f.id = g.forest_id and public.is_member(f.id)),
    g.forest_id is not null and exists (select 1 from members m where m.forest_id = g.forest_id and m.user_id = g.to_user)
  from gifts g
  where (g.to_user = auth.uid() and (g.opened_at is null or g.opened_at > now() - interval '7 days'))
     or (g.from_user = auth.uid() and (g.opened_at is null or g.opened_at > now() - interval '1 day'))
  order by g.created_at desc limit 60;
$$;

grant execute on function public.send_gift(uuid, text, text, jsonb, text, text, uuid) to authenticated;
grant execute on function public.my_gifts() to authenticated;
notify pgrst, 'reload schema';
