const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../account.js'), S = 'xmas-forest-todos-v1';

test('normLogin: 공백 빼고 소문자', () => assert.equal(A.normLogin(' Snowfan '), 'snowfan'));
test('validLogin: 2–16자 한글·영문·숫자·_.', () => {
  for (const ok of ['snowfan', '지은', 'a_b.c', 'ab', 'Snowfan']) assert.ok(A.validLogin(ok), ok);
  for (const bad of ['a', 'x'.repeat(17), 'zi eun', '지은🎄', '', null]) assert.ok(!A.validLogin(bad), String(bad));
});
test('validPin: 숫자 6자리', () => { assert.ok(A.validPin('042019')); for (const b of ['1234', '12345', '1234567', '12a456', '', null]) assert.ok(!A.validPin(b)); });
test('suggestLogin: 규칙에 맞는 닉네임만', () => { assert.equal(A.suggestLogin('Snowfan'), 'snowfan'); assert.equal(A.suggestLogin('지은🎄'), ''); assert.equal(A.suggestLogin(null), ''); });
test('pickSync: 기기 키는 빼요', () => assert.deepEqual(
  A.pickSync([[S, '[]'], [S + ':game2', '{}'], [S + ':sb', 'x'], [S + ':drawerPos', 'y'], [S + ':syncRev', '3'], [S + ':acct', 'a'], ['other', 'z']], S),
  { [S]: '[]', [S + ':game2']: '{}' }));
test('mergeTodos: 서버 순서 + 로컬에만 있는 것', () => assert.deepEqual(
  A.mergeTodos([{ id: 'a' }, { id: 'b' }], [{ id: 'b', text: 'local' }, { id: 'c' }]).map(t => t.id), ['a', 'b', 'c']));
test('firstScreen', () => {
  const f = o => A.firstScreen({ wall: false, hasSess: false, hasLocal: false, login: null, online: true, ...o });
  assert.equal(f({ wall: true }), 'none'); assert.equal(f({ login: 'snowfan' }), 'none'); assert.equal(f({ hasSess: true, online: false }), 'none');
  assert.equal(f({ hasSess: true }), 'register'); assert.equal(f({ hasLocal: true }), 'register'); assert.equal(f({}), 'login');
});
test('errMsg', () => {
  assert.match(A.errMsg('BAD_PIN:3'), /3번/); assert.match(A.errMsg('LOCKED:61'), /2분/); assert.match(A.errMsg('LOCKED:7200'), /2시간/);
  assert.equal(A.errMsg('LOGIN_TAKEN'), '이미 있는 아이디예요'); assert.equal(A.errMsg('NO_LOGIN'), '없는 아이디예요');
});
test('fakeEmail', () => assert.equal(A.fakeEmail('abc'), 'u-abc@todosnow.invalid'));

const T = (...ids) => ids.map(i => typeof i === 'string' ? { id:i, text:i } : i);
test('merge3Todos: 다른 기기에서 지운 todo 는 되살아나지 않아요', () => {
  const base = T('a', 'b'), server = T('b'), local = T('a', 'b');           // 서버에서 a 를 지움, 이 기기는 그대로
  assert.deepEqual(A.merge3Todos(base, server, local).map(t => t.id), ['b']);
  assert.deepEqual(A.merge3Todos(base, T('a', 'b'), T('b')).map(t => t.id), ['b']);   // 이 기기에서 지운 것도
});
test('merge3Todos: 한쪽만 고친 건 고친 쪽, 새로 만든 건 양쪽 다', () => {
  const base = T('a'), server = T('a', 'n'), local = [{ id:'a', text:'a', done:true }, { id:'m', text:'m' }];
  assert.deepEqual(A.merge3Todos(base, server, local), [{ id:'a', text:'a', done:true }, { id:'n', text:'n' }, { id:'m', text:'m' }]);
});
test('merge3Todos: 지웠어도 다른 쪽이 그 뒤에 고쳤으면 살려요', () => {
  assert.deepEqual(A.merge3Todos(T('a'), [], [{ id:'a', text:'고침' }]).map(t => t.text), ['고침']);
});
test('merge3Todos: base 없으면 서버 + 이 기기에만 있던 것', () => assert.deepEqual(A.merge3Todos(null, T('a'), T('a', 'c')).map(t => t.id), ['a', 'c']));
test('merge3Data: 이 기기에서 산 물건은 남고, 서버에서 바뀐 별가루도 받아요', () => {
  const g = o => JSON.stringify(Object.assign({ dust:5, wear:[] }, o));
  const out = A.merge3Data({ [S]:'[]', [S + ':game2']:g({}) }, { [S]:'[]', [S + ':game2']:g({ dust:9 }) }, { [S]:'[]', [S + ':game2']:g({ wear:['hat'] }) }, S);
  assert.deepEqual(JSON.parse(out[S + ':game2']), { dust:9, wear:['hat'] });
});
test('merge3Data: 서버에서 처음부터 다시 했으면 옛 기기 것이 되살아나지 않아요', () => {
  const base = { [S]:JSON.stringify(T('a', 'b')), [S + ':game2']:JSON.stringify({ dust:50, wear:['hat'] }) };
  const server = { [S]:'[]', [S + ':game2']:JSON.stringify({ dust:0, wear:[], resetAt:1 }) };
  const out = A.merge3Data(base, server, Object.assign({}, base, { [S + ':msg']:'hi' }), S);
  assert.equal(out[S], '[]'); assert.deepEqual(JSON.parse(out[S + ':game2']), { dust:0, wear:[], resetAt:1 }); assert.equal(out[S + ':msg'], 'hi');
});
test('mergeSwitch: 다른 계정에 합치면 산 물건·숲까지 더해요', () => {
  const server = { [S]:JSON.stringify(T('a')), [S + ':game2']:JSON.stringify({ dust:3, wear:['hat'], inv:{ star:1 }, ballSrc:[1] }), [S + ':forests']:JSON.stringify({ v:2, list:[{ forestId:'f1' }] }) };
  const local = { [S]:JSON.stringify(T('b')), [S + ':game2']:JSON.stringify({ dust:9, wear:['scarf'], inv:{ star:4 }, ballSrc:[1, 2] }), [S + ':forests']:JSON.stringify({ v:2, list:[{ forestId:'f2', code:'SNOW-X' }] }) };
  const m = A.mergeSwitch(server, local, S), g = JSON.parse(m.data[S + ':game2']);
  assert.deepEqual(JSON.parse(m.data[S]).map(t => t.id), ['a', 'b']);
  assert.deepEqual([g.dust, g.wear, g.inv.star, g.ballSrc.length], [9, ['hat', 'scarf'], 4, 2]);
  assert.deepEqual(JSON.parse(m.data[S + ':forests']).list.map(f => f.forestId), ['f1', 'f2']); assert.equal(m.addedForests[0].code, 'SNOW-X');
});
