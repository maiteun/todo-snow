-- =========================================================
-- todo snow · 선물 (Supabase)  ※ countries.sql 다음에 실행하세요
-- Supabase → SQL Editor → 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
--
-- 산타 게임에서 이기면 선물 상자를 받아요. 같은 나라 사람에게 메시지·사진을 담아 원하는 자리에 둬요.
-- 받은 사람만 메시지·사진을 볼 수 있어요. 사진은 비공개 저장소(gifts)에, 보낸 사람·받은 사람만 열 수 있어요.
-- =========================================================

create table if not exists public.gifts (
  id         uuid primary key default gen_random_uuid(),
  country_id uuid references public.countries(id),
  from_user  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_name  text not null default '',
  to_user    uuid not null references auth.users(id) on delete cascade,
  message    text not null default '' check (char_length(message) <= 300),
  image_path text,
  pos        jsonb not null default '{}'::jsonb,   -- 광장에 놓인 자리 {x, z}
  color      text not null default '#d8433f',
  created_at timestamptz not null default now(),
  opened_at  timestamptz
);
create index if not exists gifts_to on public.gifts (to_user, created_at desc);
create index if not exists gifts_from on public.gifts (from_user, created_at desc);
alter table public.gifts enable row level security;   -- 정책 없음: 아래 함수로만

-- 같은 나라 사람들 (선물 받을 사람 고르기). 이름은 가장 최근에 쓴 이름표
create or replace function public.country_people()
returns table (user_id uuid, nickname text, color text) language sql security definer stable set search_path = public as $$
  select distinct on (m.user_id) m.user_id, m.nickname, m.color
  from members m join profiles p on p.user_id = m.user_id
  where p.country_id = public.my_country() and public.my_country() is not null and m.user_id <> auth.uid()
  order by m.user_id, m.updated_at desc;
$$;

-- 선물 보내기 (같은 나라 사람에게만, 하루 20개까지)
create or replace function public.send_gift(p_to uuid, p_message text, p_image text, p_pos jsonb, p_from_name text, p_color text default '#d8433f')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_country uuid := public.my_country();
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_country is null or not exists (select 1 from profiles where user_id = p_to and country_id = v_country) then raise exception 'NOT_SAME_COUNTRY'; end if;
  if p_to = auth.uid() then raise exception 'SELF_GIFT'; end if;
  if (select count(*) from gifts where from_user = auth.uid() and created_at > now() - interval '1 day') >= 20 then raise exception 'TOO_MANY_GIFTS'; end if;
  if p_image is not null and p_image !~ ('^' || auth.uid()::text || '/[A-Za-z0-9-]+\.(jpg|png|webp)$') then raise exception 'BAD_IMAGE'; end if;
  insert into gifts (country_id, from_user, from_name, to_user, message, image_path, pos, color)
    values (v_country, auth.uid(), left(coalesce(p_from_name, ''), 20), p_to, left(coalesce(p_message, ''), 300), p_image,
            jsonb_build_object('x', coalesce((p_pos->>'x')::real, 0), 'z', coalesce((p_pos->>'z')::real, 0)), left(coalesce(p_color, '#d8433f'), 9))
    returning id into v_id;
  return v_id;
end $$;

-- 내 선물들: 받은 것(안 연 것 + 연 지 7일 안) + 보낸 것(안 열렸거나 열린 지 1일 안)
create or replace function public.my_gifts()
returns table (id uuid, from_user uuid, from_name text, to_user uuid, to_name text, message text, image_path text, pos jsonb, color text, created_at timestamptz, opened_at timestamptz)
language sql security definer stable set search_path = public as $$
  select g.id, g.from_user, g.from_name, g.to_user,
    coalesce((select m.nickname from members m where m.user_id = g.to_user order by m.updated_at desc limit 1), '친구'),
    case when g.to_user = auth.uid() or g.from_user = auth.uid() then g.message else '' end,
    g.image_path, g.pos, g.color, g.created_at, g.opened_at
  from gifts g
  where (g.to_user = auth.uid() and (g.opened_at is null or g.opened_at > now() - interval '7 days'))
     or (g.from_user = auth.uid() and (g.opened_at is null or g.opened_at > now() - interval '1 day'))
  order by g.created_at desc limit 60;
$$;

-- 선물 뜯기 (받은 사람만)
create or replace function public.open_gift(p_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  update gifts set opened_at = coalesce(opened_at, now()) where id = p_id and to_user = auth.uid() returning opened_at into v;
  if v is null then raise exception 'NO_GIFT'; end if;
  return v;
end $$;

grant execute on function public.country_people() to authenticated;
grant execute on function public.send_gift(uuid, text, text, jsonb, text, text) to authenticated;
grant execute on function public.my_gifts() to authenticated;
grant execute on function public.open_gift(uuid) to authenticated;

-- ---- 사진 저장소: 비공개, 3MB, 사진만 ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gifts', 'gifts', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 이 사진을 볼 수 있는지: 내가 올린 것 / 나한테 온 선물의 사진
create or replace function public.can_see_gift_image(p_name text) returns boolean
language sql security definer stable set search_path = public as $$
  select split_part(p_name, '/', 1) = auth.uid()::text
      or exists (select 1 from gifts g where g.image_path = p_name and g.to_user = auth.uid());
$$;
grant execute on function public.can_see_gift_image(text) to authenticated;

drop policy if exists "gift images upload" on storage.objects;
drop policy if exists "gift images read" on storage.objects;
create policy "gift images upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'gifts' and split_part(name, '/', 1) = auth.uid()::text);
create policy "gift images read" on storage.objects for select to authenticated
  using (bucket_id = 'gifts' and public.can_see_gift_image(name));

notify pgrst, 'reload schema';
