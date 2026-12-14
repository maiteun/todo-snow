// 아이디 로그인 점검: npx electron scripts/test-login.js
const { run } = require('./test-harness');
const SECRET = 's'.repeat(40);
const SNOWFAN = { users:{ u1:{ secret:SECRET } }, accounts:{ snowfan:{ uid:'u1', pin:'123456', fails:0 } } };
const calls = js => js(`__fake.get().calls`);
const tryJs = (js, code) => js(`(async () => { try { return { ok:true, v:await (${code}) }; } catch (e) { return { ok:false, e:String(e && e.message || e) }; } })()`);

run({
  '세션: 아이디+PIN 로그인': async ({ js, fresh, check }) => {
    await fresh({ db:SNOWFAN });
    const r = await tryJs(js, `__acct.loginWithPin('Snowfan', '123456')`);
    check('로그인 성공', r.ok, r);
    check('세션 uid = u1', await js(`__acct.sess && __acct.sess.uid`) === 'u1');
    check(':acct = snowfan', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
  },
  '세션: 틀린 PIN': async ({ js, fresh, check }) => {
    await fresh({ db:SNOWFAN });
    const r = await tryJs(js, `__acct.loginWithPin('snowfan', '000000')`);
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
    const r = await tryJs(js, `__acct.registerLogin(' Snowfan ', '654321')`);
    check('등록 성공', r.ok, r);
    const db = await js(`__fake.get()`);
    check('서버 계정 snowfan → me', db.accounts.snowfan && db.accounts.snowfan.uid === 'me', db.accounts);
    check('secret 32자 이상', (db.users.me.secret || '').length >= 32);
    check(':acct = snowfan, uid 그대로', await js(`__acct.acct.login + '/' + __acct.sess.uid`) === 'snowfan/me');
    check('fetchMyLogin → snowfan', await js(`__acct.fetchMyLogin()`) === 'snowfan');
  },
  '화면: 새 기기는 로그인 화면': async ({ js, fresh, check, shot }) => {
    await fresh({ flags:false });
    check('acctModal 열림', await js(`document.getElementById('acctModal').classList.contains('open')`));
    check('로그인 모드', /로그인/.test(await js(`document.getElementById('acTitle').textContent`)));
    check('길라잡이는 아직 안 뜸', !(await js(`tourModal.classList.contains('open')`)));
    await shot('login.png');
  },
  '화면: 새 기기에서 아이디+PIN 로 로그인': async ({ js, fresh, check, wait }) => {
    await fresh({ flags:false, db:SNOWFAN });
    await js(`(() => { acLogin.value = 'Snowfan'; acOk.click(); })()`); await wait(600);
    check('PIN 칸 보임', await js(`getComputedStyle(document.getElementById('acPinRow')).display !== 'none'`));
    check('확인 칸 숨김', await js(`getComputedStyle(document.getElementById('acPin2Row')).display === 'none'`));
    await js(`(() => { acPin.value = '123456'; acOk.click(); })()`); await wait(3500);
    check('다시 열린 뒤 로그인 상태', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
    check('화면 닫힘', !(await js(`document.getElementById('acctModal').classList.contains('open')`)));
  },
  '화면: 새 기기에서 없는 아이디 → 가입': async ({ js, fresh, check, wait }) => {
    await fresh({ flags:false });
    await js(`(() => { acLogin.value = 'newbie'; acOk.click(); })()`); await wait(600);
    check('확인 칸 보임(가입)', await js(`getComputedStyle(document.getElementById('acPin2Row')).display !== 'none'`));
    await js(`(() => { acPin.value = '111111'; acPin2.value = '222222'; acOk.click(); })()`); await wait(400);
    check('비번 불일치 문구', /달라요/.test(await js(`acErr.textContent`)));
    await js(`(() => { acPin.value = '111111'; acPin2.value = '111111'; acOk.click(); })()`); await wait(1500);
    check('가입됨', (await js(`__fake.get()`)).accounts.newbie !== undefined);
    await wait(1200); check('가입 뒤 길라잡이', await js(`tourModal.classList.contains('open')`));
    check('화면 닫힘', !(await js(`document.getElementById('acctModal').classList.contains('open')`)));
  },
  '화면: 기존 사용자는 등록 화면 + 닉네임 미리 채움': async ({ js, fresh, check, shot }) => {
    await fresh({ db:{ users:{ me:{} } }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' }, ':nick':'Snowfan' } });
    check('등록 모드', /만들기/.test(await js(`acTitle.textContent`)));
    check('아이디 칸 = snowfan', await js(`acLogin.value`) === 'snowfan');
    await shot('register.png');
  },
  '화면: 규칙에 안 맞는 닉네임은 빈 칸': async ({ js, fresh, check }) => {
    await fresh({ db:{ users:{ me:{} } }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' }, ':nick':'지은🎄' } });
    check('등록 모드', /만들기/.test(await js(`acTitle.textContent`)));
    check('아이디 칸 비어 있음', await js(`acLogin.value`) === '');
  },
  '화면: 이미 아이디 있는 uid 는 조용히 로그인 상태': async ({ js, fresh, check }) => {
    await fresh({ db:{ users:{ me:{ secret:SECRET } }, accounts:{ snowfan:{ uid:'me', pin:'123456', fails:0 } } }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' } } });
    check('화면 안 열림', !(await js(`acctModal.classList.contains('open')`)));
    check(':acct 채워짐', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
  },
  '화면: 오프라인이면 막지 않음': async ({ js, fresh, check }) => {
    await fresh({ db:{ offline:true }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' } } });
    check('화면 안 열림', !(await js(`acctModal.classList.contains('open')`)));
  },
  '화면: 이미 있는 아이디로 등록 → 막고 로그인 길': async ({ js, fresh, check, wait }) => {
    await fresh({ db:{ ...SNOWFAN, users:{ ...SNOWFAN.users, me:{} } }, ls:{ ':sb':{ a:'tok-me', r:'r-me', exp:9e9, uid:'me' }, ':nick':'snowfan' } });
    await js(`(() => { acPin.value = '999999'; acPin2.value = '999999'; acOk.click(); })()`); await wait(1200);
    check('이미 있는 아이디 문구', /이미 있는 아이디예요/.test(await js(`acErr.textContent`)), await js(`acErr.textContent`));
    check('로그인 전환 버튼 보임', await js(`getComputedStyle(acSwitch).display !== 'none' && /로그인/.test(acSwitch.textContent)`));
  },
  '화면: 배경화면 모드는 안 열림': async ({ js, fresh, check }) => {
    await fresh({ flags:false, query:{ wallpaper:'1' } });
    check('화면 안 열림', !(await js(`acctModal.classList.contains('open')`)));
  },
  '메뉴: 👤 계정 메뉴': async ({ js, fresh, check, wait, shot }) => {
    await fresh({ db:SNOWFAN, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'tok-u1', r:'r-u1', exp:9e9, uid:'u1' } } });
    await js(`dataBtn.click()`); await wait(400);
    check('메뉴 열림', await js(`dataModal.classList.contains('open')`));
    check('아이디 보임', /snowfan/.test(await js(`dataModal.textContent`)));
    check('백업 버튼 없음', await js(`!document.getElementById('dataExportBtn') && !document.getElementById('dataImportBtn')`));
    check('💾 아이콘 없음', await js(`dataBtn.textContent.trim()`) === '👤');
    await shot('account.png');
  },
  '메뉴: 저장이 안 되면 로그아웃 멈춤': async ({ js, fresh, check, wait }) => {
    await fresh({ db:{ ...SNOWFAN, saveFail:true }, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'tok-u1', r:'r-u1', exp:9e9, uid:'u1' } } });
    await js(`window.confirm = () => true; dataBtn.click(); acLogout.click()`); await wait(1500);
    check('여전히 로그인', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
  },
  '메뉴: 로그아웃': async ({ js, fresh, check, wait, STORE }) => {
    await fresh({ db:SNOWFAN, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'tok-u1', r:'r-u1', exp:9e9, uid:'u1' }, '':[{ id:'t1', text:'x', subs:[] }] } });
    await js(`window.confirm = () => true; dataBtn.click(); acLogout.click()`); await wait(4000);
    check('로그인 화면', await js(`acctModal.classList.contains('open') && /로그인/.test(acTitle.textContent)`));
    check(':acct 없음', await js(`localStorage.getItem('${STORE}:acct')`) === null);
    check('todo 지워짐', await js(`JSON.parse(localStorage.getItem('${STORE}') || '[]').length`) === 0);
    check('서버에는 남음', /t1/.test((await js(`__fake.get()`)).data.u1.data[STORE]));
  },
  'Jira: 바구니 버튼은 작은 글씨': async ({ js, fresh, check, wait, shot }) => {
    await fresh({ db:SNOWFAN, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'tok-u1', r:'r-u1', exp:9e9, uid:'u1' } } });
    check('#dImport .linkbtn', await js(`dImport.classList.contains('linkbtn') && !dImport.classList.contains('btn')`));
    check('#toImport .linkbtn', await js(`toImport.classList.contains('linkbtn') && !toImport.classList.contains('btn')`));
    await js(`drawer.classList.add('open')`); await wait(500); await shot('drawer-jira.png');
  },
  'I2: 다시 로그인 창은 입력 중에 초기화되지 않아요': async ({ js, fresh, check, wait }) => {
    await fresh({ db:{ ...SNOWFAN, refreshFail:true }, ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'x', r:'r-u1', exp:0, uid:'u1' } } });
    await js(`__acct.sbToken().catch(() => {})`); await wait(500);
    check('로그인 창 열림', await js(`acctModal.classList.contains('open')`));
    await js(`acPin.value = '12'`);
    await js(`__acct.sbToken().catch(() => {})`); await wait(500);
    check('입력한 비번 그대로', await js(`acPin.value`) === '12', await js(`acPin.value`));
  },
  'I3: 같은 계정으로 다시 로그인하면 이 기기 최신 데이터를 올려요': async ({ js, fresh, check, wait, STORE }) => {
    const G9 = { balls:0, flakes:0, dust:9, done:0, paints:['white'], paint:'white', decor:[], inv:{}, placed:[], splats:[], ballSrc:[], flakeSrc:[] };
    await fresh({ db:{ ...SNOWFAN, refreshFail:true, data:{ u1:{ data:{ [STORE]:'[{"id":"old","text":"x","subs":[]}]', [STORE + ':game2']:JSON.stringify({ ...G9, dust:3 }) }, rev:1 } } },
      ls:{ ':acct':{ login:'snowfan' }, ':sb':{ a:'x', r:'r-u1', exp:0, uid:'u1' }, ':syncRev':'1', '':[{ id:'old', text:'x', subs:[] }, { id:'new', text:'x', subs:[] }], ':game2':G9 } });
    await js(`__acct.sbToken().catch(() => {})`); await wait(500);
    check('다시 로그인 창', await js(`acctModal.classList.contains('open') && acLogin.value === 'snowfan'`));
    await js(`(() => { acPin.value = '123456'; acOk.click(); })()`);
    await wait(4000);
    const d = (await js(`__fake.get()`)).data.u1;
    check('서버 별가루 = 이 기기 9', JSON.parse(d.data[STORE + ':game2']).dust === 9, d.data[STORE + ':game2']);
    check('서버 todo 에 new', /"new"/.test(d.data[STORE]));
  },
});
