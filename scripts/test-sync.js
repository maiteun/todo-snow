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
    check('서버 것 + 이 기기에만 있던 todo', JSON.stringify(await localTodos(js)) === '["srv2","mine"]', await localTodos(js));
    check('save 세 번 이하 (무한 재시도 없음)', await saves(js) <= 3, await saves(js));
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
    await wait(4000);   // 켤 때 한 번 올리는 건 지나가고
    const rev = (await js(`__fake.get()`)).data.u1.rev;
    await js(`__fake.patch({ data:{ u1:{ data:{ ['${STORE}']:'[{"id":"remote","text":"x","subs":[]}]' }, rev:` + (rev + 1) + ` } } })`);
    await js(`window.dispatchEvent(new Event('focus'))`); await wait(3500);
    check('서버 것으로 바뀜', JSON.stringify(await localTodos(js)) === '["remote"]', await localTodos(js));
  },
  '두 번째 PC: 아이디 있는 uid 로 켜면 합쳐서 시작': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"srv","text":"x","subs":[]}]' }, rev:4 } } }), ls:{ ':sb':ME[':sb'], '':[{ id:'pc2', text:"x", subs:[] }] } });
    await wait(2500);
    check(':acct 채워짐', await js(`__acct.acct && __acct.acct.login`) === 'snowfan');
    check('서버 + 이 PC todo', JSON.stringify(await localTodos(js)) === '["srv","pc2"]', await localTodos(js));
  },
  'C1: 같은 값을 다시 써도 안 보냄': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base(), ls:{ ...ME, '':[{ id:'t1', text:'x', subs:[] }] } }); await wait(4000);
    const n = await saves(js);
    await js(`localStorage.setItem('${STORE}', localStorage.getItem('${STORE}'))`); await wait(3800);
    check('save 없음', await saves(js) === n, [n, await saves(js)]);
  },
  'C1: 저장 끝난 뒤 다른 기기 새 rev 는 충돌 없이 받아요': async ({ js, fresh, check, wait }) => {
    await fresh({ db:base(), ls:ME });
    await js(`localStorage.setItem('${STORE}', '[{"id":"a1","text":"x","subs":[]}]')`); await wait(4000);
    const n = await saves(js), rev = (await js(`__fake.get()`)).data.u1.rev;
    await js(`__fake.patch({ data:{ u1:{ data:{ ['${STORE}']:'[{"id":"other","text":"x","subs":[]}]' }, rev:${'${rev + 1}'} } } })`.replace('${rev + 1}', rev + 1));
    await js(`window.dispatchEvent(new Event('focus'))`); await wait(3500);
    check('충돌 없이 받음 (save 는 다시 연 뒤 많아야 한 번)', await saves(js) <= n + 1, [n, await saves(js)]);
    check('서버 것 받음', JSON.stringify(await localTodos(js)) === '["other"]', await localTodos(js));
  },
  'C1: 숲 읽은 위치만 바뀌면 안 보내고, 받을 때 이 기기 위치는 그대로': async ({ js, fresh, check, wait }) => {
    const fs = (evt, unread) => JSON.stringify({ v:2, active:null, list:[{ forestId:'f1', code:'SNOW-X', name:'숲', nick:'Snowfan', color:'#14b8a6', share:true, lastEvt:evt, chatSeen:evt, unread }] });
    await fresh({ db:base(), ls:{ ...ME, ':forests':fs(10, false) } }); await wait(4000);
    const n = await saves(js);
    await js(`localStorage.setItem('${STORE}:forests', ${JSON.stringify(fs(99, true))})`); await wait(3800);
    check('save 없음', await saves(js) === n, [n, await saves(js)]);
    await js(`__fake.patch({ data:{ u1:{ data:{ ['${STORE}:forests']:${JSON.stringify(fs(5, false))}, ['${STORE}']:'[]' }, rev:50 } } })`);
    await js(`__acct.pullAndApply({ mergeLocal:false })`);
    check('이 기기 lastEvt 유지', await js(`JSON.parse(localStorage.getItem('${STORE}:forests')).list[0].lastEvt`) === 99);
  },
  'I1: 합친 뒤 올리기가 실패해도 저장이 멈추지 않아요': async ({ js, fresh, check }) => {
    await fresh({ db:base({ data:{ u1:{ data:{ [STORE]:'[{"id":"a","text":"x","subs":[]}]' }, rev:2 } }, saveFail:true }), ls:{ ...ME, ':syncRev':'2', '':[{ id:'c', text:'x', subs:[] }] } });
    const r = await js(`__acct.pullAndApply({ mergeLocal:true }).then(() => 'ok', e => 'throw ' + e.message)`);
    check('pullAndApply 가 던지지 않음', r === 'ok', r);
  },
});
