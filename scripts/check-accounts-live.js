// 실제 Supabase 로 아이디 계정 흐름을 점검해요 (supabase/accounts.sql 실행 뒤)
// node scripts/check-accounts-live.js   · 테스트 계정 2개가 생기고, 끝에 지우는 SQL 을 출력해요
const URL_ = 'https://hwagbuiyjeninalofbtj.supabase.co', KEY = 'sb_publishable_MhzqWvqtLeV7-90ax2PIPw_ENwnGPDb';
const DOMAIN = process.env.TS_DOMAIN || 'todosnow.invalid';
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, n);
let failed = 0; const made = [];
const ok = (n, cond, why) => { console.log((cond ? 'ok   ' : 'FAIL ') + n + (cond ? '' : ' · ' + why)); if (!cond) failed++; return cond; };
async function call(path, body, tok, method = 'POST'){
  const r = await fetch(URL_ + path, { method, headers:{ apikey:KEY, ...(tok ? { Authorization:'Bearer ' + tok } : {}), 'Content-Type':'application/json' }, body:body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { ok:r.ok, status:r.status, j, err:(j && (j.message || j.msg || j.error_description)) || t };
}
const rpc = (fn, body, tok) => call('/rest/v1/rpc/' + fn, body, tok);
async function anon(){ const r = await call('/auth/v1/signup', {}); const uid = r.j && r.j.user && r.j.user.id; if (uid) made.push(uid); return { tok:r.j && r.j.access_token, uid }; }

(async () => {
  const login = 'zz_check_' + rnd(6), secret = rnd(40);
  const A = await anon(); ok('1 익명 A', !!A.tok, 'signup 실패');
  let r = await rpc('login_exists', { p_login:login });
  if (!ok('2 login_exists → false', r.ok && r.j === false, r.status + ' ' + r.err)) return done();
  r = await rpc('register_login', { p_login:login, p_pin:'123456', p_secret:secret }, A.tok);
  ok('3 register_login', r.ok, r.err);
  r = await rpc('login_exists', { p_login:login.toUpperCase() });
  ok('4 login_exists(대문자) → true', r.ok && r.j === true, r.err);
  const B = await anon();
  r = await rpc('register_login', { p_login:login, p_pin:'123456', p_secret:rnd(40) }, B.tok);
  ok('5 같은 아이디 → LOGIN_TAKEN', !r.ok && /LOGIN_TAKEN/.test(r.err), r.err);
  r = await rpc('login_secret', { p_login:login, p_pin:'123456' });
  const row = r.ok ? r.j : null;
  ok('6 login_secret → A', row && row.user_id === A.uid && row.secret === secret, r.err);
  r = await call('/auth/v1/token?grant_type=password', { email:'u-' + A.uid + '@' + DOMAIN, password:secret });
  const sub = r.j && r.j.user && r.j.user.id;
  if (!ok('7 비밀번호 로그인 → 같은 uid', r.ok && sub === A.uid, r.status + ' ' + r.err)) return done();
  const tok = r.j.access_token;
  r = await rpc('my_login', {}, tok);
  ok('8 my_login', r.ok && r.j === login, r.err);
  r = await rpc('save_user_data', { p_data:{ k:'v' }, p_base_rev:0 }, tok);
  ok('9a save_user_data(0) → 1', r.ok && Number(r.j) === 1, r.err);
  r = await rpc('save_user_data', { p_data:{ k:'w' }, p_base_rev:0 }, tok);
  ok('9b 옛 rev → REV_CONFLICT', !r.ok && /REV_CONFLICT/.test(r.err), r.err);
  r = await call('/rest/v1/user_data?select=data,rev', undefined, tok, 'GET');
  ok('9c 내 user_data 읽기', r.ok && r.j[0] && r.j[0].rev === 1, r.err);
  r = await call('/rest/v1/user_data?select=data,rev', undefined, B.tok, 'GET');
  ok('9d 남(B)은 못 읽음', r.ok && r.j.length === 0, r.err);
  r = await call('/rest/v1/accounts?select=secret', undefined, B.tok, 'GET');
  ok('9e accounts 직접 읽기 막힘', !r.ok || r.j.length === 0, JSON.stringify(r.j));
  const errs = [];
  for (let i = 0; i < 5; i++) { r = await rpc('login_secret', { p_login:login, p_pin:'000000' }); errs.push(String(r.j && r.j.error)); }
  ok('10 틀린 PIN 4번 BAD_PIN, 5번째 LOCKED', errs.slice(0, 4).every(e => /BAD_PIN:/.test(e)) && /LOCKED:/.test(errs[4]), errs.join(' | '));
  ok('10a 첫 잠금은 15분', errs[4] === 'LOCKED:900', errs[4]);
  r = await rpc('login_secret', { p_login:login, p_pin:'1234' });
  ok('10c 4자리 비번은 형식 오류', r.ok && r.j && r.j.error === 'BAD_PIN_FORMAT', JSON.stringify(r.j));
  r = await rpc('login_secret', { p_login:login, p_pin:'123456' });
  ok('10b 잠긴 동안 맞는 PIN 도 LOCKED', r.ok && /LOCKED:/.test(r.j && r.j.error), JSON.stringify(r.j));
  done();
})().catch(e => { console.log('FAIL 예외 · ' + e.message); failed++; done(); });

function done(){
  if (made.length) console.log("\n정리용 SQL:\ndelete from auth.users where id in ('" + made.join("','") + "');");
  process.exit(failed ? 1 : 0);
}
