-- 아이디 + 비번 6자리 로그인, 내 데이터 서버 저장
-- Supabase SQL Editor 에 전체를 붙여넣고 Run. 여러 번 실행해도 괜찮아요.
-- 설계: docs/superpowers/specs/2026-12-12-login-design.md
--
-- 방식: 아이디를 만들면 지금 쓰던 (익명) Auth 계정을 그대로 정식 계정으로 바꿔요.
--   Auth 비밀번호는 사람이 모르는 긴 무작위 값(secret)이고, 그 값은 accounts 표에 잠겨 있어요.
--   비번 6자리(PIN)가 맞을 때만 login_secret 이 secret 을 돌려줘요 → 앱이 그걸로 로그인.
--   PIN 을 틀리면 5번마다 잠겨요: 15분 → 1시간 → 그 뒤로는 3시간씩.
--   마지막으로 틀린 지 24시간이 지나면 틀린 횟수가 0 으로 돌아가요 (가끔 하는 오타가 쌓여서 잠기지 않게,
--   남이 일부러 틀려도 길어야 3시간만 막히게). 6자리 + 이 속도면 한 계정을 1년 내내 노려도 맞힐 확률이 1~2% 수준이에요.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.accounts (
  login        text primary key,
  user_id      uuid not null unique references auth.users(id) on delete cascade,
  pin_hash     text not null,
  secret       text not null,
  fails        int  not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.accounts add column if not exists last_fail_at timestamptz;
alter table public.accounts enable row level security;   -- 정책 없음: 아무도 직접 못 읽어요 (아래 함수로만)
revoke all on public.accounts from anon, authenticated;

create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  rev        bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;
drop policy if exists "user_data own read" on public.user_data;
create policy "user_data own read" on public.user_data for select using (user_id = auth.uid());
revoke insert, update, delete on public.user_data from anon, authenticated;   -- 쓰기는 save_user_data 로만
grant select on public.user_data to authenticated;

-- 아이디 규칙: 앞뒤 공백 빼고 소문자, 2–16자 한글·영문·숫자·_·.
create or replace function public.norm_login(p text) returns text
language sql immutable set search_path = public as $$ select lower(btrim(coalesce(p, ''))) $$;

create or replace function public.login_exists(p_login text) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from accounts where login = public.norm_login(p_login));
$$;

create or replace function public.my_login() returns text
language sql security definer stable set search_path = public as $$
  select login from accounts where user_id = auth.uid();
$$;

create or replace function public.register_login(p_login text, p_pin text, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare v_uid uuid := auth.uid(); v_login text := public.norm_login(p_login); v_email text;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_login !~ '^[0-9a-z가-힣_.]{2,16}$' then raise exception 'BAD_LOGIN'; end if;
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then raise exception 'BAD_PIN_FORMAT'; end if;
  if length(coalesce(p_secret, '')) < 32 then raise exception 'BAD_SECRET'; end if;
  if exists (select 1 from public.accounts where user_id = v_uid) then raise exception 'ALREADY_HAS_LOGIN'; end if;
  if exists (select 1 from public.accounts where login = v_login) then raise exception 'LOGIN_TAKEN'; end if;
  v_email := 'u-' || v_uid || '@todosnow.invalid';
  begin
    insert into public.accounts (login, user_id, pin_hash, secret) values (v_login, v_uid, crypt(p_pin, gen_salt('bf')), p_secret);
  exception when unique_violation then raise exception 'LOGIN_TAKEN';
  end;
  update auth.users set email = v_email, encrypted_password = crypt(p_secret, gen_salt('bf')), email_confirmed_at = coalesce(email_confirmed_at, now()),
    is_anonymous = false, raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"provider":"email","providers":["email"]}'::jsonb, updated_at = now()
  where id = v_uid;
  if not exists (select 1 from auth.identities where user_id = v_uid and provider = 'email') then
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_uid::text, v_uid, jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  end if;
end $$;

-- 오류도 예외가 아니라 json 으로 돌려줘요 (예외를 내면 틀린 횟수 기록까지 되돌려지니까)
-- 성공: { user_id, secret } / 실패: { error: 'NO_LOGIN' | 'LOCKED:<남은초>' | 'BAD_PIN:<다음 잠금까지 남은 횟수>' | 'BAD_PIN_FORMAT' }
create or replace function public.login_secret(p_login text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts%rowtype; v_fails int; v_lock interval;
begin
  if coalesce(p_pin, '') !~ '^[0-9]{6}$' then return json_build_object('error', 'BAD_PIN_FORMAT'); end if;
  select * into a from public.accounts where login = public.norm_login(p_login) for update;
  if not found then return json_build_object('error', 'NO_LOGIN'); end if;
  if a.locked_until is not null and a.locked_until > now() then
    return json_build_object('error', 'LOCKED:' || ceil(extract(epoch from a.locked_until - now()))::int);
  end if;
  if a.pin_hash = crypt(p_pin, a.pin_hash) then
    update public.accounts set fails = 0, locked_until = null, last_fail_at = null where login = a.login;
    return json_build_object('user_id', a.user_id, 'secret', a.secret);
  end if;
  -- 마지막으로 틀린 지 24시간이 지났으면 처음부터 다시 세요
  v_fails := case when a.last_fail_at is null or a.last_fail_at < now() - interval '24 hours' then 1 else a.fails + 1 end;
  if v_fails % 5 = 0 then
    v_lock := case v_fails / 5 when 1 then interval '15 minutes' when 2 then interval '1 hour' else interval '3 hours' end;
    update public.accounts set fails = v_fails, locked_until = now() + v_lock, last_fail_at = now() where login = a.login;
    return json_build_object('error', 'LOCKED:' || extract(epoch from v_lock)::int);
  end if;
  update public.accounts set fails = v_fails, last_fail_at = now() where login = a.login;
  return json_build_object('error', 'BAD_PIN:' || (5 - v_fails % 5));
end $$;

-- 내 데이터 저장: 서버 rev 가 내가 아는 rev 와 같을 때만 (다르면 다른 기기가 먼저 쓴 것)
create or replace function public.save_user_data(p_data jsonb, p_base_rev bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_rev bigint;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.accounts where user_id = v_uid) then raise exception 'NO_LOGIN'; end if;
  select rev into v_rev from public.user_data where user_id = v_uid for update;
  if not found then
    if coalesce(p_base_rev, 0) <> 0 then raise exception 'REV_CONFLICT'; end if;
    insert into public.user_data (user_id, data, rev) values (v_uid, coalesce(p_data, '{}'::jsonb), 1)
    on conflict (user_id) do nothing;
    if not found then raise exception 'REV_CONFLICT'; end if;
    return 1;
  end if;
  if v_rev <> coalesce(p_base_rev, -1) then raise exception 'REV_CONFLICT'; end if;
  update public.user_data set data = coalesce(p_data, '{}'::jsonb), rev = v_rev + 1, updated_at = now() where user_id = v_uid;
  return v_rev + 1;
end $$;

revoke all on function public.login_exists(text), public.login_secret(text, text), public.my_login(), public.register_login(text, text, text), public.save_user_data(jsonb, bigint) from public;
grant execute on function public.login_exists(text), public.login_secret(text, text) to anon, authenticated;
grant execute on function public.my_login(), public.register_login(text, text, text), public.save_user_data(jsonb, bigint) to authenticated;

-- ── 관리자: 비번 초기화 (아이디와 새 PIN 을 바꿔서 실행) ──────────────────────
-- 잠금을 풀고, 안쪽 비밀번호(secret)도 새로 만들어요. 그 사람 기기들은 다음 토큰 갱신 때까지는 그대로 쓰여요.
-- do $$ declare v_login text := 'snowfan'; v_pin text := '000000'; v_secret text := encode(extensions.gen_random_bytes(24), 'hex'); v_uid uuid;
-- begin
--   update public.accounts set pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf')), secret = v_secret, fails = 0, locked_until = null, last_fail_at = null
--   where login = v_login returning user_id into v_uid;
--   update auth.users set encrypted_password = extensions.crypt(v_secret, extensions.gen_salt('bf')) where id = v_uid;
-- end $$;
--
-- ── 관리자: 잠금만 풀기 ──
-- update public.accounts set fails = 0, locked_until = null, last_fail_at = null where login = 'snowfan';
