# todo snow · 데이터 구조

어디에 무엇이 저장되는지 한곳에 정리한 문서예요. 기능을 고칠 때 이 표를 먼저 보고, 바꾸면 이 문서도 같이 고쳐 주세요.

## 한눈에 보기

| 범위 | 무엇 | 어디에 |
|---|---|---|
| **나 혼자** | todo, 레벨, 눈송이·눈덩이·별가루, 상점에서 산 것, 눈사람 옷, 한마디, **내 트리**(혼자 칠한 자국) | 내 컴퓨터 (localStorage) + 아이디가 있으면 서버(`user_data`)에도 |
| **숲마다 따로** | 그 숲에서의 이름표·색, todo 공개 여부, 읽은 위치 | 내 컴퓨터 (`:forests`) |
| **숲 사람 모두가 같이** | 멤버 목록, **숲의 트리**(같이 칠한 자국), 채팅, 한마디 댓글, 인사·하트 | 서버 (Supabase) |

- 숲은 여러 개 들 수 있어요. 한 번에 **하나의 숲**(또는 "내 트리")만 화면에 보여요.
- 레벨·별가루·옷은 숲과 상관없이 나 하나예요. 어느 숲에서 던져도 별가루는 내 것이에요.
- 숲에 들어가 있는 동안 "내 트리"는 숨겨질 뿐, 지워지지 않아요.

---

## 1. 내 컴퓨터 (localStorage)

모든 키는 `xmas-forest-todos-v1` 로 시작해요 (아래 표에서는 `:` 뒷부분만 적어요).
데스크톱 앱의 데이터 폴더는 앱 이름이 바뀌어도 `%APPDATA%\크리스마스 할 일 숲` 그대로예요 (`main.js` 의 `app.setPath('userData', …)`).

| 키 | 내용 | 비고 |
|---|---|---|
| *(접두어 그대로)* | todo 목록 `[{ id, text, done, createdAt, doneAt, subs[], note, link, src, jira, hidden, … }]` | `hidden: true` = 숲 동료에게 숨기기 |
| `:game2` | 게임 상태 `G` = `{ flakes, balls, dust, done, paints, paint, decor, inv, placed, splats, ballSrc, flakeSrc, wear, look }` | `splats` = **내 트리**에 칠한 자국 (최대 900개) |
| `:forests` | 숲 목록 (아래 참고) | v2 |
| `:sb` | 서버 로그인(익명 계정) `{ a, r, exp, uid }` | 이 계정으로 모든 숲에 들어가 있어요 |
| `:msg`, `:msgAt` | 머리 위 한마디와 쓴 시각 | 댓글은 이 시각(`msgAt`)에 묶여요 |
| `:nick` | 마지막으로 쓴 이름표 | 새 숲에 들어갈 때 기본값 |
| `:replySeen` | 한마디 댓글 읽은 위치 `{ "<사람id>|<msgAt>": 이벤트id }` | 숲과 상관없이 겹치지 않아요 |
| `:jiraBase`, `:jiraAuto`, `:jiraDaily`, `:jiraSyncedAt`, `:jiraLog`, `:jiraDigestAt` | Jira 설정·동기화 기록 | `:jiraLog` 는 5일치만 |
| `:updLatest` | 마지막으로 확인한 최신 버전 | 오프라인에서도 업데이트 화면을 띄우려고 |
| `:sound`, `:chatOpen`, `:widgetAlpha` | 화면 설정 | |
| `:seeded`, `:cleared-1`, `:reset-game-2`, `:onboarded`, `:jiraHinted`, `:joinHinted`, `:throwTipDone`, `:shareNotice`, `:updSeen` | 한 번만 보여줄 안내를 이미 봤는지 | |

### `:forests` 구조

```json
{
  "v": 2,
  "active": "<지금 보고 있는 숲 id, 없으면 null = 내 트리>",
  "list": [
    {
      "forestId": "uuid", "code": "SNOW-XXXXX", "name": "RTT",
      "nick": "이 숲에서의 이름표", "color": "#d8433f",
      "share": true,          // 이 숲에 내 todo 제목 보여주기
      "lastEvt": 1234,        // 이 숲에서 처리한 마지막 이벤트 id
      "lastLevel": 3,         // 레벨업 알림을 한 번만 보내려고
      "chatSeen": 1200,       // 채팅 읽은 위치
      "unread": false         // 안 보고 있는 숲에 새 활동이 있음 (빨간 점)
    }
  ]
}
```

- 예전 버전(숲 하나만 쓰던 때)의 `:forest`, `:shareTodos`, `:chatSeen` 는 처음 켤 때 이 구조로 옮기고 지워요.
- 서버에서 내가 그 숲 멤버가 아니게 되면(나갔거나 지워짐) 목록에서 자동으로 빠져요.

| `:acct` | 로그인한 아이디 `{ login }` | 비번·secret 은 저장하지 않아요 |
| `:syncRev`, `:syncAt` | 서버에 마지막으로 맞춘 rev, 그 시각 | 기기마다 따로 |

### ☁️ 서버 저장 (`user_data`, 아이디가 있을 때)
- 💾 백업 파일은 없어졌어요. 대신 위 키 중 **기기에 묶인 것을 뺀 전부**를 서버에 저장해요 (빼는 목록: `account.js` 의 `SKIP` — `:sb`, `:acct`, `:device`, `:drawerPos`, `:syncRev` 등).
- 바뀌면 3초 모아서 `save_user_data(data, 아는 rev)` 로 올려요. 서버 rev 가 다르면(다른 기기가 먼저 씀) 서버 것을 받아 다시 열어요.
- 창으로 돌아올 때·1분마다 서버 rev 를 보고 새것이면 받아요.
- 다른 기기에서 로그인하면 서버 것으로 바꾸고, 그 기기에만 있던 todo 는 합칠지 물어봐요.
- 배경화면 모드는 동기화하지 않아요.

---

## 2. 서버 (Supabase · `supabase/schema.sql`)

| 표 | 한 줄 = | 주요 칸 |
|---|---|---|
| `forests` | 숲 하나 | `id`, `code`(초대 코드), `name`, `is_public`(이웃 공개, neighbors.sql) |
| `members` | 어떤 숲의 어떤 사람 (`forest_id + user_id`) | `nickname`, `color`, `level`, `done_count`, `coverage`, `balls`, `tree`, `todos`, `updated_at` |
| `accounts` | 아이디 하나 (`supabase/accounts.sql`) | `login`(소문자), `user_id`, `pin_hash`, `secret`, `fails`, `locked_until` — 아무도 직접 못 읽고 RPC 로만 |
| `user_data` | 한 사람의 내 데이터 | `user_id`, `data`(키→값), `rev` — 내 줄만 읽기, 쓰기는 `save_user_data` |
| `events` | 숲에서 일어난 일 하나 | `forest_id`, `from_user`, `to_user`, `kind`, `payload`, `created_at` |

- 같은 사람이 숲마다 `members` 줄을 하나씩 가져요. 숲마다 이름표·공개 todo 가 다를 수 있는 이유예요.
- `members.tree` = `{ msg, msgAt, look }` (한마디, 한마디 쓴 시각, 입은 옷)
- `members.todos` = `[{ t: 제목, d: 0|1 }]` (공개한 것만, 진행 중 25개 + 최근 끝낸 10개)
- `updated_at` 이 2분 30초 안이면 "접속 중"으로 봐요. 보고 있는 숲은 5초마다, 나머지 숲은 1분마다 올려요.

### `events.kind`

| kind | payload | 뜻 |
|---|---|---|
| `paint` | `{ k, u, v, c }` | 숲의 트리에 눈덩이 자국 (층 번호, 위치 u·v 0~1, 색 `#rrggbb`) |
| `cheer` | `{ k:'chat', text }` | 채팅 (24시간 지난 건 화면에서 안 보여요) |
| `cheer` | `{ k:'reply', mid, text }` + `to_user` | 한마디 댓글 (`mid` = 그 한마디의 `msgAt`) |
| `wave`, `heart` | `{}` + `to_user` | 인사, 하트 |
| `levelup` | `{ level }` | 레벨업 소식 |
| `done`, `join` | — | 아직 안 써요 (예약) |

- 숲의 트리는 `paint` 이벤트를 최근 900개까지 다시 그려서 만들어요.
- 보안: 같은 숲 멤버만 읽고 쓸 수 있고, 남의 `members` 줄은 못 고쳐요 (RLS).
- 서버의 오래된 이벤트는 지우지 않고 쌓여요. 나중에 정리가 필요하면 `created_at` 기준으로 지우면 돼요 (`paint` 는 지우면 트리 자국도 사라져요).

## 3. 이웃 숲 구경 (`supabase/neighbors.sql`)
- 숲 멤버가 🌲 창에서 "이웃에게 우리 숲 보여주기"를 켜면 `forests.is_public = true`.
- `list_public_forests()`: 공개된 숲 무작위 30개 / `peek_forest(id)`: 공개된 숲의 이름, 눈사람(이름표·색·레벨·끝낸 개수·눈 덮임·옷·집 꾸미기), 트리 자국 900개.
- todo 제목, 한마디, 채팅·댓글, 초대 코드는 이웃에게 보내지 않아요. 구경 중에는 내 칠하기·인사가 그 숲에 올라가지 않아요.
- 화면: 광장 북쪽(트리 뒤) 끝 표지판으로 걸어가면 구경, 아무 끝으로 다시 걸어가면 돌아와요. 동·서쪽 끝은 내 숲들(🏠 내 트리 포함) 사이를 오가요.
- 로컬: `:drawerPos`(바구니를 띄운 위치·크기), `:walkHint`(걷기 안내를 봤는지).

## 나라 (countries.sql)

- `countries` (id, name, code): 나라. 숲(`forests.country_id`)은 꼭 한 나라에 속해요. 처음 만든 나라는 `flitto` (기존 숲·사람 전부).
- `profiles` (user_id, country_id): 사람이 속한 나라. 숲 초대 코드로 처음 들어간 숲의 나라가 돼요. 숲을 새로 만들 때 나라가 없으면 나라 코드가 필요해요.
- `admins` (user_id): 나라를 만들고(`admin_create_country`) 옮겨 다닐 수 있는(`admin_move_me`) 사람. SQL 로만 등록.
- 다른 나라 숲은 초대 코드로도 못 들어가고(`NO_FOREST`), 이웃 숲 목록·구경도 내 나라 안에서만.
- 기본 세계 (world.sql): `countries.is_default` 인 나라. 나라 없는 새 사람이 숲을 만들면 나라 코드를 묻지 않고 여기로. 기본 세계 숲은 처음엔 비공개(`is_public=false`).
- `countries.prefix`: flitto 는 `FLITTO` → flitto 숲 코드는 `SNOW-FLITTO-XXXXX`. 예전 `SNOW-XXXXX` 도 `find_forest_by_code` 가 받아줘요. 기본 세계 사람이 FLITTO 코드로 들어오면 flitto 로 옮겨져요(반대는 안 됨).
- 앱: 관리자에게만 🌲 창 아래 "👑 나라" 칸이 보여요. 숲 탭·표지판·산 이름표는 지금 나라의 숲만.

## 익명 사용 통계 (app_pings)

- 기기마다 하루 한 번 `ping(device, version, os)`. device 는 앱이 만든 무작위 번호(`:device`), 이름·todo 는 안 보내요.
- 로컬 키: `:device`, `:pingDay`. 보기: countries.sql 아래 예시 쿼리.
