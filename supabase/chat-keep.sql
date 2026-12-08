-- =========================================================
-- todo snow · 채팅 보관 10일 (Supabase)
-- Supabase → SQL Editor → 전부 붙여넣고 Run (여러 번 실행해도 괜찮아요)
--
--  · 채팅·한마디 댓글·1:1 대화(events.kind = 'cheer')는 10일 동안만 읽을 수 있어요
--  · 새 글이 올라올 때 그 숲의 10일 지난 글을 지워요 (따로 예약 작업 없이)
--  · 칠하기(paint) 같은 다른 기록은 그대로예요
-- =========================================================

drop policy if exists "events read" on public.events;
create policy "events read" on public.events for select
  using (public.is_member(forest_id) and (kind <> 'cheer' or created_at > now() - interval '10 days'));

create or replace function public.prune_old_chat() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from events where forest_id = new.forest_id and kind = 'cheer' and created_at < now() - interval '10 days';
  return null;
end $$;
revoke execute on function public.prune_old_chat() from public, anon, authenticated;

drop trigger if exists events_prune_chat on public.events;
create trigger events_prune_chat after insert on public.events
  for each row when (new.kind = 'cheer') execute function public.prune_old_chat();

notify pgrst, 'reload schema';
