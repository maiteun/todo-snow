// 내 데이터 서버 동기화 점검: npx electron scripts/test-sync.js
const { run, STORE } = require('./test-harness');
const SECRET = 's'.repeat(40);
const base = (extra = {}) => ({ users:{ u1:{ secret:SECRET } }, accounts:{ snowfan:{ uid:'u1', pin:'1234', fails:0 } }, ...extra });
const ME = { ':acct':{ login:'snowfan' }, ':sb':{ a:'tok-u1', r:'r-u1', exp:9e9, uid:'u1' } };
const saves = async js => (await js(`__fake.get().calls`)).filter(c => c.includes('save_user_data')).length;
const localTodos = js => js(`JSON.parse(localStorage.getItem('${STORE}') || '[]').map(t => t.id)`);

run({
  '바뀌면 3초 뒤 서버에 저장': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base(), ls:ME });
    await js(`localStorage.setItem('${STORE}', JSON.stringify([{ id:'t1', text:'x', text:"x", subs:[] }]))`); await wait(1000);
    check('3초 전엔 아직 안 보냄', await saves(js) === 0);
    await wait(3000);
    const d = (await js(`__fake.get()`)).data.u1;
    check('서버에 t1', d && /t1/.test(d.data[STORE]), d);
    check('rev 1', d && d.rev === 1);
    check(':syncRev = 1', await js(`localStorage.getItem('${STORE}:syncRev')`) === '1');
    check('기기 키는 안 올라감', d && !('${STORE}:sb' in d.data) && !('${STORE}:acct' in d.data));
  },
  '기기 키만 바뀌면 안 보냄': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base(), ls:ME }); await wait(4000);   // 켤 때 한 번 저장되는 건 지나가고
    const n = await saves(js);
    await js(`localStorage.setItem('${STORE}:drawerPos', '{"x":1}')`); await wait(3800);
    check('save 없음', await saves(js) === n);
  },
  '아이디 없으면 안 보냄': async ({ js, fresh, check, wait }) => {
    await fresh({ db:{ users:{ u1:{} } }, ls:{ ':sb':ME[':sb'] } });
    await js(`acctModal.classList.remove('open'); localStorage.setItem('${STORE}', '[{"id":"t9","text":"x","subs":[]}]')`); await wait(3800);
    check('save 없음', await saves(js) === 0);
  },
  '다른 기기가 먼저 썼으면 서버 것을 받아요': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"srv","text":"x","subs":[]}]' }, rev:5 } } }), ls:{ ...ME, ':syncRev':'5' } });
    await js(`__fake.patch({ data:{ u1:{ data:{ ['${STORE}']:'[{"id":"srv2","text":"x","subs":[]}]' }, rev:6 } } })`);   // 다른 기기가 몰래 씀
    await js(`localStorage.setItem('${STORE}', '[{"id":"mine","text":"x","subs":[]}]')`); await wait(6500);
    check('서버 것으로 바뀜', JSON.stringify(await localTodos(js)) === '["srv2"]', await localTodos(js));
    check('save 두 번 이하', await saves(js) <= 2, await saves(js));
    check(':syncRev 6 이상', Number(await js(`localStorage.getItem('${STORE}:syncRev')`)) >= 6);
  },
  '서버 데이터 없는 계정: 로컬을 지우지 않고 올려요': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base(), ls:{ ...ME, '':[{ id:'keep', text:"x", subs:[] }] } });
    await js(`__acct.pullAndApply({ mergeLocal:true })`); await wait(500);
    check('로컬 그대로', JSON.stringify(await localTodos(js)) === '["keep"]', await localTodos(js));
    const d = (await js(`__fake.get()`)).data.u1;
    check('서버에 올라감', d && /keep/.test(d.data[STORE]), d);
  },
  '로그인 합치기: 서버 [a,b] + 로컬 [b,c] → [a,b,c]': async ({ js, fresh, check }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"a","text":"x","subs":[]},{"id":"b","text":"x","subs":[]}]', [STORE + ':game2']:'{"balls":7,"flakes":0,"dust":3,"done":0,"paints":["white"],"paint":"white","decor":[],"inv":{},"placed":[],"splats":[],"ballSrc":[],"flakeSrc":[]}' }, rev:2 } } }),
      ls:{ ...ME, ':syncRev':'2', '':[{ id:'b', text:"x", subs:[] }, { id:'c', text:"x", subs:[] }], ':game2':{ balls:0, flakes:0, dust:9, done:0, paints:['white'], paint:'white', decor:[], inv:{}, placed:[], splats:[], ballSrc:[], flakeSrc:[] } } });
    await js(`__acct.pullAndApply({ mergeLocal:true })`);
    check('todo 합침', JSON.stringify(await localTodos(js)) === '["a","b","c"]', await localTodos(js));
    await js(`__test_saveGame && __test_saveGame()`).catch(() => {});   // 새로고침 전에 앱이 예전 G 를 저장하려 해도
    check('게임 상태는 서버 것', await js(`JSON.parse(localStorage.getItem('${STORE}:game2')).dust`) === 3);
  },
  '창으로 돌아오면 새 데이터를 받아요': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"old","text":"x","subs":[]}]' }, rev:1 } } }), ls:{ ...ME, ':syncRev':'1', '':[{ id:'old', text:"x", subs:[] }] } });
    await js(`__fake.patch({ data:{ u1:{ data:{ ['${STORE}']:'[{"id":"remote","text":"x","subs":[]}]' }, rev:3 } } })`);
    await js(`window.dispatchEvent(new Event('focus'))`); await wait(3500);
    check('서버 것으로 바뀜', JSON.stringify(await localTodos(js)) === '["remote"]', await localTodos(js));
  },
  '두 번째 PC: 아이디 있는 uid 로 켜면 합쳐서 시작': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"srv","text":"x","subs":[]}]' }, rev:4 } } }), ls:{ ':sb':ME[':sb'], '':[{ id:'pc2', text:"x", subs:[] }] } });
    await wait(2500);
    check(':acct 채워짐', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
    check('서버 + 이 PC todo', JSON.stringify(await localTodos(js)) === '["srv","pc2"]', await localTodos(js));
  },
});
