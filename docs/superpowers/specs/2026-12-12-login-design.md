# 아이디 + 비번 4자리 로그인, 내 데이터 서버 저장 · 설계

2026-12-12

## 왜

- 지금은 todo·게임 기록이 그 PC의 localStorage 에만 있고, 서버 계정은 기기마다 자동으로 생기는 익명 계정이에요. 기기를 바꾸면 💾 백업 파일을 들고 다녀야 했어요.
- 원하는 것: **아이디만 치면 어느 기기에서든 내 데이터가 그대로** 나오는 것. 다른 사람들도 똑같이.
- 사용자는 이걸로 백업 기능을 대신하고 싶어해요.

## 목표

1. 아이디 + 4자리 숫자 비번으로 가입·로그인.
   - DB에 없는 아이디 → 가입(비번 4자리 정하기, 확인용으로 한 번 더).
   - DB에 있는 아이디 → 아이디 + 비번으로 로그인.
   - 가입하려는 아이디가 이미 있으면 "이미 있는 아이디예요"로 막아요.
2. 개인 데이터(todo, 게임 상태, 숲 목록 등)를 서버에 저장하고, 로그인한 기기에서 내려받아요.
3. **지금 쓰는 사람들의 데이터를 잃지 않기**: 업데이트 후 **딱 한 번** 아이디·비번을 등록해요(건너뛸 수 없음). 등록하면 지금 쓰던 계정·데이터가 그대로 아이디에 묶여요. 사용자가 "로그인이 잘 되는지 다 같이 확인되게" 원해서 권유 대신 필수로 바꿨어요.
4. 사용자(기존 익명 uid)의 기존 데이터·숲·선물이 아이디 "내계정"에 그대로 묶여요.
5. 💾 백업/가져오기 기능을 없애요.
6. Jira 로그인 버튼을 눈에 덜 띄는 작은 위계로 내려요.

## 하지 않는 것

- 이메일, 비번 찾기, 소셜 로그인. (비번을 잊으면 관리자가 SQL 로 초기화 — 아래 참고)
- 여러 기기에서 **동시에** 고친 내용을 정교하게 합치기. 한 번에 한 기기를 주로 쓴다고 봐요.
- 숲 이름표를 아이디로 바꾸기. 아이디와 숲 이름표는 따로예요.
- Jira 로그인 상태 서버 저장 (지금처럼 기기마다 다시 로그인).

## 실패로 보는 것

- 업데이트 후 기존 사용자가 등록 화면에서 데이터를 잃거나, 등록을 못 해서 앱을 못 쓰게 되는 것 (아이디가 겹치면 다른 아이디를 고를 수 있어야 해요).
- 아이디를 만들었는데 uid 가 바뀌어 숲 멤버십·받은 선물·채팅 기록이 끊기는 것.
- 아이디만 알면 4자리를 계속 찍어서 남의 계정에 들어갈 수 있는 것.
- 사용자에게 `@todosnow` 같은 가짜 이메일이 보이는 것.

## 제약

- Supabase 프로젝트 `hwagbuiyjeninalofbtj`, publishable 키만 앱에 있어요. service_role 키는 쓰지 않아요 (HANDOFF 원칙).
- 서버 변경은 `supabase/*.sql` 파일을 사용자가 SQL Editor 에 붙여넣어 실행하는 방식. 여러 번 실행해도 안전해야 해요.
- Supabase Auth 비밀번호는 최소 6자 → 4자리 PIN 을 그대로 비밀번호로 못 써요.
- 앱은 프레임워크 없는 `index.html` 하나(4000줄). `wallpaper.html` 은 `index.html` 에 `<script>window.WALLPAPER_MODE=true;</script>` 한 줄만 더한 복사본이라 같이 바꿔야 해요.
- 서버 호출은 `sb(method, path, body)` / `sbToken()` (fetch 직접, supabase-js 없음). 세션은 localStorage `:sb` = `{ a, r, exp, uid }`.

## 방법 (검토한 것)

| | 방법 | 장점 | 단점 |
|---|---|---|---|
| A | Supabase Auth 이메일+비번을 그대로 (`<아이디>@todosnow` + PIN 늘려서) | 제일 간단 | 비번 틀린 횟수로 잠글 수 없음 → 4자리는 금방 뚫림 |
| B | 계정 표·인증을 전부 직접 (Edge Function 등) | 자유도 | 서버 함수 배포, RLS·숲 구조 대부분 다시 |
| **C (선택)** | Auth 계정에는 **사람이 모르는 긴 무작위 비밀번호**를 걸고, 그 비밀번호를 PIN 확인 RPC 뒤에 잠가 둠 | uid 유지(숲 그대로), PIN 틀린 횟수 잠금 가능, 서버 함수 배포 불필요 | SQL 이 조금 복잡 |

사용자는 C 를 골랐어요. 아이디 입력 시 `@todosnow` 를 앱이 몰래 붙이는 점은 A/C 공통이라 사용자 화면은 같아요.

## 설계

### 서버 (`supabase/accounts.sql`, 새 파일)

```
accounts(
  login      text primary key,      -- 소문자로 맞춘 아이디
  user_id    uuid unique not null references auth.users on delete cascade,
  pin_hash   text not null,         -- crypt(pin, gen_salt('bf'))
  secret     text not null,         -- 그 사람 Auth 비밀번호 (무작위 32자 이상)
  fails      int  not null default 0,
  locked_until timestamptz,
  created_at timestamptz default now()
)
-- RLS 켜고 정책 없음 → 아무도 직접 못 읽음. RPC(security definer)로만.

user_data(
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb not null,        -- localStorage 키 → 값(문자열)
  rev        bigint not null default 0,
  updated_at timestamptz default now()
)
-- RLS: user_id = auth.uid() 인 줄만 select/insert/update.
```

RPC (모두 `security definer`, `search_path` 고정):

- `login_exists(p_login) → bool` — 아이디 칸 입력 후 "가입/로그인" 분기용.
- `register_login(p_login, p_pin, p_secret)` — **호출한 사람(auth.uid())** 의 Auth 계정을 정식 계정으로 바꿔요.
  - 아이디 규칙 검사(아래), 이미 있으면 `LOGIN_TAKEN`, 이미 아이디가 있는 uid 면 `ALREADY_HAS_LOGIN`.
  - `auth.users` 의 그 줄에 `email = u-<user_id>@todosnow.app`, `encrypted_password = crypt(p_secret, gen_salt('bf'))`, `email_confirmed_at = now()`, `is_anonymous = false` 를 넣어요. (이메일 확인 메일이 안 가게, Auth 설정을 바꾸지 않아도 되게)
  - `accounts` 에 줄 추가.
- `login_secret(p_login, p_pin) → { user_id, secret }` — PIN 이 맞으면 돌려줘요.
  - `locked_until > now()` → `LOCKED:<남은초>`.
  - 틀리면 `fails + 1` (**맞힐 때까지 누적, 시간 지나도 0으로 안 돌아감**). 5번째·10번째·15번째… 틀릴 때마다 잠금: 10분 → 1시간 → 6시간 → 24시간(이후 계속 24시간). 에러 `BAD_PIN:<다음 잠금까지 남은 횟수>`. → 하루 최대 몇 번만 찍을 수 있어 4자리를 맞히는 데 수년이 걸려요. *(Claude 판단)*
  - 맞으면 `fails = 0`, `locked_until = null`.
  - 대가: 남이 일부러 틀려서 내 계정을 잠가둘 수 있어요. 동료끼리 쓰는 앱이라 받아들이고, 관리자 SQL 로 풀어요. *(Claude 판단)*
  - 없는 아이디 → `NO_LOGIN`.
- `my_login() → text | null` — 지금 내 uid 에 묶인 아이디. 기기에 `:acct` 가 없는데 uid 에 아이디가 있으면(같은 계정을 쓰던 두 번째 PC 등) 조용히 `:acct` 를 채우고 동기화를 시작해요. *(Claude 판단)*
- 비번 초기화(관리자): 함수 `admin_reset_pin(login, new_pin)` 대신 파일 아래 주석 SQL 로. PIN 해시를 바꾸고 `fails`/`locked_until` 을 풀고, **`secret` 과 Auth 비밀번호도 새로 만들어요**(예전 것이 샌 경우 대비). *(Claude 판단)*

아이디 규칙: 2–16자, 한글·영문·숫자·`_`·`.`, 앞뒤 공백 제거, **대소문자 구분 없음**(저장은 소문자). 이메일로 쓸 때는 한글 때문에 `login` 을 그대로 못 쓰니 **이메일 = `u-<user_id>@todosnow.app`** 로 해요 (아이디→uid 는 `accounts` 표로 찾아요). → 로그인 순서: `login_secret` 이 `secret` 과 함께 `user_id` 도 돌려주고, 앱은 `u-<user_id>@todosnow.app` + `secret` 으로 `/auth/v1/token?grant_type=password`.

PIN 규칙: 숫자 정확히 4자리.

### 앱: 세션

- `sbToken()` 은 그대로 (refresh 실패 시 익명 가입). 단 **로그인된 계정(`:acct` 있음)이면 refresh 실패 시 익명 가입하지 않고** 로그인 화면을 띄워요 (몰래 다른 uid 로 바뀌지 않게).
- 새 localStorage 키 `:acct` = `{ login }` (화면 표시용). 비번·secret 은 기기에 저장하지 않아요.

### 앱: 처음 켰을 때

| 상황 | 화면 |
|---|---|
| `:sb` 도 todo 도 없는 새 기기 | **로그인 화면**: 아이디 입력 → 있으면 PIN 4칸(로그인) / 없으면 PIN 4칸 + 확인 4칸(가입). 건너뛰기 없음 (기존 사용자도 필수라 맞춤) *(Claude 판단)* |
| 기존 사용자 (`:sb` 또는 todo 있음, `my_login()` 이 없음) | **최초 1회 등록 화면** (건너뛰기 없음): "이제 아이디로 어디서든 이어 써요 · 지금 쓰던 todo와 숲은 그대로예요". 아이디 칸에 `:nick` 을 미리 채워둬요(소문자, 규칙에 안 맞으면 비움). 아이디 + PIN 4칸 + 확인 4칸 → `register_login`. 아이디가 이미 있으면 "이미 있는 아이디예요 · 다른 아이디를 골라 주세요 · 내 아이디라면 [로그인]" |
| 로그인된 사용자 | 평소 화면 |
| 배경화면 모드(`WALLPAPER_MODE`) | 지금처럼. 로그인·등록 화면·동기화 모두 안 해요 (배경화면에서 타이핑이 어렵고, 메인 앱과 서로 덮어쓰지 않게) *(Claude 판단)* |

- 첫 실행 판단 전에 `:sb` 가 있으면 `my_login()` 을 먼저 불러요. 아이디가 있으면 위 표의 "로그인된 사용자"로 보고, **첫 동기화는 합치기**: 서버 `user_data` 가 없으면 로컬을 올리고, 있으면 서버 것을 쓰되 로컬에만 있는 todo(id 기준)는 더해요.
- 다른 기기에서 아이디로 로그인해 uid 가 바뀔 때, 그 기기의 예전 익명 uid 가 들어가 있던 숲 멤버 줄은 그대로 둬요 (💤 눈사람으로 남음). *(Claude 판단)*

- 기존 사용자가 등록 → `register_login` → 바로 지금 데이터를 `user_data` 로 올려요. uid 는 그대로라 숲·선물·채팅 다 유지.
- 등록 화면이 뜨기 전에 서버에 못 닿으면(오프라인) 평소 화면으로 열고, 다음에 켤 때 다시 등록 화면을 띄워요 (앱을 못 쓰게 막지 않게). *(Claude 판단)*

### 앱: 다른 기기에서 로그인 (이미 로컬 데이터가 있을 때)

- 이 기기에 익명으로 쌓인 todo 가 있으면 물어봐요: "이 기기에 있던 todo N개를 내계정 에 합칠까요? [합치기] [버리기]". 합치기 = todo 배열만 id 기준으로 합침(게임 상태·숲은 서버 것).
- 그다음 서버 `user_data` 로 localStorage 를 바꾸고 `location.reload()`.

### 앱: 데이터 동기화

- 올리는 키: `STORE` 로 시작하는 모든 키 **중 기기에 묶인 것 빼고**. 빼는 것: `:sb`, `:acct`, `:device`, `:pingDay`, `:drawerPos`, `:widgetAlpha`, `:chatOpen`, `:sound`, `:updLatest`, `:seenVersion`, `:updNotes`, `:workDay`, `:seenAt`, `:jiraSyncedAt`, `:jiraDigestAt`, `:focus`(진행 중 집중 타이머). (나머지 — todo, `:game2`, `:forests`, `:msg`, 한 번만 볼 안내 플래그 등 — 은 올려요)
- 저장(`lsSet` 과 todo/G 저장 함수)이 일어나면 "더러움" 표시 → **3초 모아서** `user_data` 에 upsert (`rev` 를 1 올려 저장, 서버 rev 가 내 rev 와 다르면 = 다른 기기가 먼저 씀).
- 다른 기기가 먼저 쓴 경우: 서버 것을 받아 바꾸고 다시 그려요. 토스트 "다른 기기에서 바뀐 내용을 불러왔어요". (최근 3초 이내 이 기기 변경은 잃을 수 있음 — 하지 않는 것 참고)
- 창이 다시 보일 때(`visibilitychange`/focus)와 1분마다 서버 `rev` 를 확인해 새것이면 받아요.
- 로그인 안 된(익명) 사용자는 동기화하지 않아요 (지금과 같음).
- 오프라인이면 조용히 다음에 다시 시도.

### 앱: 계정 메뉴

- 💾 버튼 자리를 👤 로 바꿔요. 열면: 아이디(또는 "아이디 없음 · 만들기"), "마지막 저장 ○분 전", [로그아웃], [처음부터 다시하기](기존 resetData, 문구에서 백업 언급 제거).
- 로그아웃: 확인 후 `STORE` 키 전부 지우고 로그인 화면으로. (서버 데이터는 그대로)

### 💾 백업 기능 제거

- `dataModal` 의 내보내기/가져오기, `collectData`/`exportData`/`importData` 지우기. `askText` 는 다른 곳에서 쓰면 남기기.
- `docs/DATA.md` 의 백업 절을 "서버 저장(user_data)" 절로 바꾸기, `accounts`/`user_data` 표 추가.

### Jira 버튼 위계 낮추기

- 바구니 아래 `🎫 Jira 로그인` 버튼(`dImport`, 지금 `.btn`)과 붙여넣기 창의 `toImport` 를 **작은 글씨 링크 스타일**(회색, 작은 크기)로. 첫 실행 길라잡이의 "Jira 연결하기" 토스트(`jiraHint`)는 없애요.
- 기능은 그대로 (누구나 쓸 수 있음).

## 사용자 데이터 옮기기 (내 계정)

Windows PC 가 12/10 백업보다 최신이라, **Windows PC 에서 등록**해요. 12/10 백업 파일은 쓰지 않아요.

1. Windows PC: 새 버전 업데이트 → 등록 화면에서 아이디 `내계정` + PIN. → 기존 uid 와 그 PC 데이터가 서버로.
2. 이 Mac: 새 버전 → 로그인 화면에서 `내계정` + PIN. 이 Mac 설치본에 있던 익명 데이터의 todo 는 합칠지 물어봐요.
3. 순서가 중요해요: **Windows 에서 먼저 등록**한 뒤 Mac 에서 로그인. Mac 이 먼저 켜지면 Mac 의 익명 계정이 등록 화면을 띄우니, 그때는 "내 아이디라면 [로그인]" 이 안 되므로(아직 내계정 없음) Mac 은 Windows 등록 뒤에 업데이트해요.

## 빌더에게 맡기는 것

- 로그인 화면 모양 (앱의 기존 모달·유리 스타일을 따라). PIN 4칸 입력 UI.
- 동기화 디바운스·폴링 세부, 오류 문구.
- **앱을 고치기 전에 먼저** `auth.users` 직접 수정이 password grant 로그인과 맞는지 실제로 확인하는 것 (`auth.identities` 에 email 줄이 필요하면 같이 넣기). 안 되면 `PUT /auth/v1/user` 로 이메일·비밀번호를 거는 방법으로 가고, 그때는 사용자에게 Supabase 의 "Confirm email" 을 끄도록 안내해요. *(Claude 판단)*
- 가짜 이메일 도메인: 실제로 메일이 남에게 가지 않는 도메인(예: `todosnow.invalid`). GoTrue 가 형식 검사로 거절하면 가장 가까운 대안으로. *(Claude 판단)*
- 기존 `scripts/test-*.js` 방식(Electron + fetch 가짜)으로 가입/로그인/잠금/동기화/기존 사용자 최초 등록 점검 스크립트.
- `wallpaper.html` 을 `index.html` 과 같게 유지.

## 사용자가 할 일

- 새 `supabase/accounts.sql` 을 Supabase SQL Editor 에서 실행.


## 검토 후 바뀐 점 (2026-12-14)
- 비번은 숫자 6자리로 늘렸어요. 4자리는 공개 키만으로 오래 시도하면 맞힐 수 있었어요.
- 잠금: 5번 틀릴 때마다 15분 → 1시간 → 그 뒤 3시간씩. 마지막으로 틀린 지 24시간이 지나면 횟수가 0으로 돌아가요 (`accounts.last_fail_at`).
- 동기화 충돌은 마지막으로 같이 본 서버 내용(`:syncBase`, 기기에만 저장)을 기준으로 세 갈래로 합쳐요. 지운 todo는 되살아나지 않고, 한쪽만 바꾼 게임 상태 필드는 그쪽 것을 살려요.
- 다른 계정으로 로그인하며 합치면 todo·산 물건(별가루는 많은 쪽)·숲까지 가져가고, 숲에는 새 계정으로 다시 들어가요.
- 로그아웃은 올리는 중인 저장을 기다리고, 다른 기기와 충돌하면 멈추고 합쳐요. 입력 중이거나 창이 열려 있으면 다른 기기 변경을 받는 새로고침을 미뤄요.
