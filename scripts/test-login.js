// 아이디 로그인 점검: npx electron scripts/test-login.js
const { run } = require('./test-harness');
const SECRET = 's'.repeat(40);
const SNOWFAN = { users:{ u1:{ secret:SECRET } }, accounts:{ snowfan:{ uid:'u1', pin:'1234', fails:0 } } };
const calls = js => js(`__fake.get().calls`);
const tryJs = (js, code) => js(`(async () => { try { return { ok:true, v:await (${code}) }; } catch (e) { return { ok:false, e:String(e && e.message || e) }; } })()`);

run({
  '세션: 아이디+PIN 로그인': async ({ js, fresh, check }) => {
    await fresh({ db:SNOWFAN });
    const r = await tryJs(js, `__acct.loginWithPin('Snowfan', '1234')`);
    check('로그인 성공', r.ok, r);
    check('세션 uid = u1', await js(`__acct.sess && __acct.sess.uid`) === 'u1');
    check(':acct = snowfan', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
  },
  '세션: 틀린 PIN': async ({ js, fresh, check }) => {
    await fresh({ db:SNOWFAN });
    const r = await tryJs(js, `__acct.loginWithPin('snowfan', '0000')`);
    check('BAD_PIN 오류', !r.ok && /BAD_PIN:/.test(r.e), r);
    check(':acct 그대로 없음', await js(`__acct.acct`) === null);
  },
  '세션: 로그인 계정은 refresh 실패해도 익명 가입 안 함': async ({ js, fresh, check }) => {
    await fresh({ db:{ ...SNOWFAN, refreshFail:true }, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'x', r:'r-u1', exp:0, uid:'u1' } } });
    const r = await tryJs(js, `__acct.sbToken()`);
    check('NEED_LOGIN', !r.ok && /NEED_LOGIN/.test(r.e), r);
    check('signup 호출 없음', !(await calls(js)).some(c => c.includes('/auth/v1/signup')), await calls(js));
  },
  '세션: 아이디 없는 사람은 지금처럼 익명 가입': async ({ js, fresh, check }) => {
    await fresh({ db:{ refreshFail:true }, ls:{ ':sb':{ a:'x', r:'r-old', exp:0, uid:'old' } } });
    const r = await tryJs(js, `__acct.sbToken()`);
    check('토큰 받음', r.ok && /^tok-anon-/.test(r.v), r);
  },
  '세션: 등록하면 :acct 저장, 같은 uid 유지': async ({ js, fresh, check }) => {
    await fresh({ db:{ users:{ me:{} } }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' } } });
    const r = await tryJs(js, `__acct.registerLogin(' Snowfan ', '4321')`);
    check('등록 성공', r.ok, r);
    const db = await js(`__fake.get()`);
    check('서버 계정 snowfan → me', db.accounts.snowfan && db.accounts.snowfan.uid === 'me', db.accounts);
    check('secret 32자 이상', (db.users.me.secret || '').length >= 32);
    check(':acct = snowfan, uid 그대로', await js(`__acct.acct.login + '/' + __acct.sess.uid`) === 'snowfan/me');
    check('fetchMyLogin → snowfan', await js(`__acct.fetchMyLogin()`) === 'snowfan');
  },
});
