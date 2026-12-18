/* 아이디 로그인·내 데이터 동기화의 순수 로직 (화면·서버 호출 없음)
   index.html 에서는 window.Acct, 테스트(node --test)에서는 require 로 써요. 설계: docs/superpowers/specs/2026-12-12-login-design.md */
(function () {
  const DOMAIN = 'todosnow.invalid';
  // 기기에 묶인 키 (서버에 안 올려요). 모두 STORE 뒤에 붙는 이름
  const SKIP = [':sb', ':acct', ':device', ':pingDay', ':drawerPos', ':widgetAlpha', ':chatOpen', ':sound', ':notifs', ':notifSeen', ':updLatest', ':seenVersion', ':updNotes',
    ':workDay', ':seenAt', ':jiraSyncedAt', ':jiraDigestAt', ':focus', ':syncRev', ':syncAt', ':syncHash', ':syncBase'];
  const normLogin = s => String(s == null ? '' : s).trim().toLowerCase();
  const validLogin = s => s != null && /^[0-9a-z가-힣_.]{2,16}$/.test(normLogin(s));
  const PIN_LEN = 6;
  const validPin = s => new RegExp('^\\d{' + PIN_LEN + '}$').test(String(s == null ? '' : s));
  const suggestLogin = nick => validLogin(nick) ? normLogin(nick) : '';
  const fakeEmail = uid => 'u-' + uid + '@' + DOMAIN;
  const isSynced = (k, store) => typeof k === 'string' && k.startsWith(store) && !SKIP.includes(k.slice(store.length));
  function pickSync(entries, store){ const out = {}; for (const [k, v] of entries) if (isSynced(k, store) && typeof v === 'string') out[k] = v; return out; }
  function mergeTodos(server, local){ const have = new Set(server.map(t => t.id)); return server.concat(local.filter(t => !have.has(t.id))); }
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const P = s => { if (typeof s !== 'string') return null; try { return JSON.parse(s); } catch { return null; } };
  /* 세 갈래 합치기: base = 두 기기가 마지막으로 같이 본 서버 내용. base 에서 바뀐 쪽을 살려요.
     - 한쪽에서 지운 todo 는 다른 쪽이 그 뒤로 고치지 않았다면 지워진 채로 (되살아나지 않게)
     - 한쪽만 고친 todo 는 고친 쪽, 둘 다 고쳤으면 서버 쪽 · 새로 만든 todo 는 양쪽 다 살려요
     base 가 없으면(처음 맞추는 기기) 예전처럼 서버 것 + 이 기기에만 있던 것 */
  function merge3Todos(base, server, local){
    const B = new Map((base || []).map(t => [t.id, t])), S = new Set(server.map(t => t.id)), L = new Map(local.map(t => [t.id, t])), out = [];
    for (const t of server) { const b = B.get(t.id), l = L.get(t.id);
      if (!l) { if (!(b && same(b, t))) out.push(t); continue; }          // 이 기기에서 지웠고 서버는 그대로면 지워요
      out.push(b && same(b, t) && !same(b, l) ? l : t); }
    for (const t of local) { if (S.has(t.id)) continue; const b = B.get(t.id);
      if (!b || !same(b, t)) out.push(t); }                                // 새로 만들었거나, 서버에서 지웠어도 이 기기에서 그 뒤에 고쳤으면 살려요
    return out; }
  // 객체(게임 상태 등) 필드 단위: 이 기기만 바꾼 필드는 이 기기 것, 나머지는 서버 것
  function merge3Obj(base, server, local){ const out = Object.assign({}, server); if (!base || !local) return out;
    for (const k of Object.keys(local)) if (!same(local[k], base[k]) && same(server[k], base[k])) out[k] = local[k];
    return out; }
  // 저장소 전체(키 → 문자열). todo 목록과 게임 상태는 안쪽까지 합쳐요
  function merge3Data(base, server, local, store){
    const out = Object.assign({}, server);
    if (base) { for (const k of Object.keys(local)) if (local[k] !== base[k] && server[k] === base[k]) out[k] = local[k];
      for (const k of Object.keys(base)) if (!(k in local) && server[k] === base[k]) delete out[k]; }
    else for (const k of Object.keys(local)) if (!(k in out)) out[k] = local[k];
    const ts = P(server[store]) || [], tl = P(local[store]) || [];
    out[store] = JSON.stringify(merge3Todos(base ? P(base[store]) || [] : null, ts, tl));
    const gk = store + ':game2', gs = P(server[gk]), gl = P(local[gk]);
    if (gs && gl) out[gk] = JSON.stringify(merge3Obj(base ? P(base[gk]) : null, gs, gl));
    return out; }
  // 다른 계정으로 들어가면서 이 기기 것을 합칠 때: 산 물건은 합치고, 별가루·눈덩이는 많은 쪽
  function mergeGameUnion(server, local){ if (!server) return local; if (!local) return server;
    const out = Object.assign({}, server), uni = (x, y) => { const r = [...(x || [])]; for (const v of y || []) if (!r.some(w => same(w, v))) r.push(v); return r; };
    for (const k of ['paints', 'wear', 'decor', 'homeOwned']) out[k] = uni(server[k], local[k]);
    out.inv = Object.assign({}, server.inv); for (const [k, n] of Object.entries(local.inv || {})) out.inv[k] = Math.max(out.inv[k] || 0, n || 0);
    for (const k of ['dust', 'done', 'gifts']) out[k] = Math.max(server[k] || 0, local[k] || 0);
    for (const k of ['ballSrc', 'flakeSrc']) if ((local[k] || []).length > (server[k] || []).length) out[k] = local[k];
    return out; }
  function mergeForests(server, local){ const s = server || { v:2, active:null, list:[] }; if (!local || !Array.isArray(local.list)) return { forests:s, added:[] };
    const list = [...(s.list || [])], added = [];
    for (const f of local.list) if (f && f.forestId && !list.some(x => x.forestId === f.forestId)) { list.push(f); added.push(f); }
    return { forests:Object.assign({}, s, { list }), added }; }
  function mergeSwitch(server, local, store){   // 서로 다른 계정: base 없이 '이 기기 것 더하기'
    const out = Object.assign({}, server);
    out[store] = JSON.stringify(mergeTodos(P(server[store]) || [], P(local[store]) || []));
    const gk = store + ':game2'; if (local[gk]) out[gk] = JSON.stringify(mergeGameUnion(P(server[gk]), P(local[gk])));
    const fk = store + ':forests', m = mergeForests(P(server[fk]), P(local[fk])); if (m.added.length) out[fk] = JSON.stringify(m.forests);
    return { data:out, addedForests:m.added }; }
  function firstScreen({ wall, hasSess, hasLocal, login, online }){
    if (wall || login || !online) return 'none';
    return hasSess || hasLocal ? 'register' : 'login';
  }
  function errMsg(code){
    const c = String(code || ''), n = (c.split(':')[1] || '').trim();
    if (c.startsWith('BAD_PIN:')) return `비번이 달라요 · ${n}번 더 틀리면 잠깐 잠겨요`;
    if (c.startsWith('LOCKED:')) { const s = Number(n) || 0; return '너무 많이 틀렸어요 · ' + (s >= 3600 ? Math.ceil(s / 3600) + '시간' : Math.max(1, Math.ceil(s / 60)) + '분') + ' 뒤에 다시 해 주세요'; }
    return ({ LOGIN_TAKEN:'이미 있는 아이디예요', NO_LOGIN:'없는 아이디예요', BAD_LOGIN:'아이디는 2–16자 한글·영문·숫자로 해 주세요',
      BAD_PIN_FORMAT:'비번은 숫자 6자리예요', ALREADY_HAS_LOGIN:'이 계정은 이미 아이디가 있어요', NEED_LOGIN:'다시 로그인해 주세요' })[c] || c;
  }
  const Acct = { DOMAIN, SKIP, PIN_LEN, merge3Todos, merge3Obj, merge3Data, mergeGameUnion, mergeForests, mergeSwitch, normLogin, validLogin, validPin, suggestLogin, fakeEmail, isSynced, pickSync, mergeTodos, firstScreen, errMsg };
  if (typeof module !== 'undefined' && module.exports) module.exports = Acct; else window.Acct = Acct;
})();
