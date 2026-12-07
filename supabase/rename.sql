-- 숲 이름 바꾸기 (그 숲 멤버면 누구나). Supabase → SQL Editor 에서 한 번 실행하면 돼요.
create or replace function public.rename_forest(p_forest uuid, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare v text := left(trim(coalesce(p_name, '')), 20);
begin
  if not public.is_member(p_forest) then raise exception 'NOT_MEMBER'; end if;
  if v = '' then raise exception 'EMPTY_NAME'; end if;
  update forests set name = v where id = p_forest;
  return v;
end $$;

grant execute on function public.rename_forest(uuid, text) to authenticated;
