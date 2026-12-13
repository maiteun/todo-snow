/* 아이디 로그인·내 데이터 동기화의 순수 로직 (화면·서버 호출 없음)
   index.html 에서는 window.Acct, 테스트(node --test)에서는 require 로 써요. 설계: docs/superpowers/specs/2026-12-12-login-design.md */
(function () {
  const DOMAIN = 'todosnow.invalid';
  // 기기에 묶인 키 (서버에 안 올려요). 모두 STORE 뒤에 붙는 이름
  const SKIP = [':sb', ':acct', ':device', ':pingDay', ':drawerPos', ':widgetAlpha', ':chatOpen', ':sound', ':updLatest', ':seenVersion', ':updNotes',
    ':workDay', ':seenAt', ':jiraSyncedAt', ':jiraDigestAt', ':focus', ':syncRev', ':syncAt', ':syncHash'];
  const normLogin = s => String(s == null ? '' : s).trim().toLowerCase();
  const validLogin = s => s != null && /^[0-9a-z가-힣_.]{2,16}$/.test(normLogin(s));
  const validPin = s => /^\d{4}$/.test(String(s == null ? '' : s));
  const suggestLogin = nick => validLogin(nick) ? normLogin(nick) : '';
  const fakeEmail = uid => 'u-' + uid + '@' + DOMAIN;
  const isSynced = (k, store) => typeof k === 'string' && k.startsWith(store) && !SKIP.includes(k.slice(store.length));
  function pickSync(entries, store){ const out = {}; for (const [k, v] of entries) if (isSynced(k, store) && typeof v === 'string') out[k] = v; return out; }
  function mergeTodos(server, local){ const have = new Set(server.map(t => t.id)); return server.concat(local.filter(t => !have.has(t.id))); }
  function firstScreen({ wall, hasSess, hasLocal, login, online }){
    if (wall || login || !online) return 'none';
    return hasSess || hasLocal ? 'register' : 'login';
  }
  function errMsg(code){
    const c = String(code || ''), n = (c.split(':')[1] || '').trim();
    if (c.startsWith('BAD_PIN:')) return `비번이 달라요 · ${n}번 더 틀리면 잠깐 잠겨요`;
    if (c.startsWith('LOCKED:')) { const s = Number(n) || 0; return '너무 많이 틀렸어요 · ' + (s >= 3600 ? Math.ceil(s / 3600) + '시간' : Math.max(1, Math.ceil(s / 60)) + '분') + ' 뒤에 다시 해 주세요'; }
    return ({ LOGIN_TAKEN:'이미 있는 아이디예요', NO_LOGIN:'없는 아이디예요', BAD_LOGIN:'아이디는 2–16자 한글·영문·숫자로 해 주세요',
      BAD_PIN_FORMAT:'비번은 숫자 4자리예요', ALREADY_HAS_LOGIN:'이 계정은 이미 아이디가 있어요', NEED_LOGIN:'다시 로그인해 주세요' })[c] || c;
  }
  const Acct = { DOMAIN, SKIP, normLogin, validLogin, validPin, suggestLogin, fakeEmail, isSynced, pickSync, mergeTodos, firstScreen, errMsg };
  if (typeof module !== 'undefined' && module.exports) module.exports = Acct; else window.Acct = Acct;
})();
