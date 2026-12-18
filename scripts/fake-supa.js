// 테스트용 가짜 Supabase (렌더러의 fetch 를 바꿔 끼워요). 상태는 localStorage '__fakedb' 에 둬서 reload 해도 남아요.
// db = { users:{uid:{secret}}, accounts:{login:{uid,pin,fails,locked}}, data:{uid:{data,rev}}, calls:[], offline, refreshFail, saveFail }
// accounts.sql 의 RPC 를 흉내내요 (잠금은 5번째 실패에 LOCKED 만).
module.exports = `(() => { const of = window.fetch;
  const L = () => JSON.parse(localStorage.getItem('__fakedb') || '{"users":{},"accounts":{},"data":{},"calls":[]}');
  const S = d => localStorage.setItem('__fakedb', JSON.stringify(d));
  window.__fake = { get: L, set: S, patch: p => S(Object.assign(L(), p)) };
  const J = (b, st = 200) => new Response(JSON.stringify(b), { status:st, headers:{ 'content-type':'application/json' } });
  const E = (m, st = 400) => J({ message:m }, st);
  const tokFor = uid => ({ access_token:'tok-' + uid, refresh_token:'r-' + uid, expires_in:3600, user:{ id:uid } });
  window.fetch = async (u, o = {}) => { u = String(u); if (!/supabase/.test(u)) return of(u, o);
    const db = L(), m = o.method || 'GET', body = o.body ? JSON.parse(o.body) : {}, path = u.split('.co')[1] || u;
    const auth = (o.headers && (o.headers.Authorization || o.headers.authorization)) || '', me = auth.startsWith('Bearer tok-') ? auth.slice(11) : null;
    db.calls.push(m + ' ' + path.split('?')[0] + (path.includes('grant_type=') ? '?' + path.split('grant_type=')[1] : '')); S(db);
    if (db.offline) throw new TypeError('Failed to fetch');
    const save = () => S(db);
    if (path.startsWith('/auth/v1/signup')) { const uid = 'anon-' + Math.random().toString(36).slice(2, 8); db.users[uid] = {}; save(); return J(tokFor(uid)); }
    if (path.includes('grant_type=refresh_token')) { if (db.refreshFail) return E('Invalid Refresh Token', 400); return J(tokFor(body.refresh_token.slice(2))); }
    if (path.includes('grant_type=password')) { const uid = (body.email.match(/^u-(.+)@todosnow\\.invalid$/) || [])[1];
      return uid && db.users[uid] && db.users[uid].secret === body.password ? J(tokFor(uid)) : E('Invalid login credentials', 400); }
    const rpc = (path.match(/\\/rpc\\/(\\w+)/) || [])[1], norm = s => String(s || '').trim().toLowerCase();
    if (rpc === 'login_exists') return J(!!db.accounts[norm(body.p_login)]);
    if (rpc === 'my_login') { const e = Object.entries(db.accounts).find(([, a]) => a.uid === me); return J(e ? e[0] : null); }
    if (rpc === 'register_login') { const l = norm(body.p_login);
      if (!me) return E('NOT_SIGNED_IN'); if (Object.values(db.accounts).some(a => a.uid === me)) return E('ALREADY_HAS_LOGIN');
      if (db.accounts[l]) return E('LOGIN_TAKEN'); if (!/^\\d{6}$/.test(body.p_pin)) return E('BAD_PIN_FORMAT');
      db.accounts[l] = { uid:me, pin:body.p_pin, fails:0 }; db.users[me] = { secret:body.p_secret }; save(); return J(null); }
    if (rpc === 'login_secret') { if (!/^\\d{6}$/.test(body.p_pin || '')) return J({ error:'BAD_PIN_FORMAT' }); const a = db.accounts[norm(body.p_login)]; if (!a) return J({ error:'NO_LOGIN' });
      if (a.locked) return J({ error:'LOCKED:600' });
      if (a.pin === body.p_pin) { a.fails = 0; save(); return J({ user_id:a.uid, secret:db.users[a.uid].secret }); }
      a.fails++; if (a.fails % 5 === 0) { a.locked = true; save(); return J({ error:'LOCKED:600' }); } save(); return J({ error:'BAD_PIN:' + (5 - a.fails % 5) }); }
    if (rpc === 'save_user_data') { if (db.saveFail) return E('boom', 500); const cur = db.data[me];
      if ((cur ? cur.rev : 0) !== body.p_base_rev) return E('REV_CONFLICT');
      db.data[me] = { data:body.p_data, rev:(cur ? cur.rev : 0) + 1 }; save(); return J(db.data[me].rev); }
    if (path.startsWith('/rest/v1/user_data')) { const d = db.data[me]; return J(d ? [{ data:d.data, rev:d.rev }] : []); }
    return J([]); };
})()`;
