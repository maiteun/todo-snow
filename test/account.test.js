const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../account.js'), S = 'xmas-forest-todos-v1';

test('normLogin: 공백 빼고 소문자', () => assert.equal(A.normLogin(' Snowfan '), 'snowfan'));
test('validLogin: 2–16자 한글·영문·숫자·_.', () => {
  for (const ok of ['snowfan', '지은', 'a_b.c', 'ab', 'Snowfan']) assert.ok(A.validLogin(ok), ok);
  for (const bad of ['a', 'x'.repeat(17), 'zi eun', '지은🎄', '', null]) assert.ok(!A.validLogin(bad), String(bad));
});
test('validPin: 숫자 4자리', () => { assert.ok(A.validPin('0420')); for (const b of ['123', '12345', '12a4', '', null]) assert.ok(!A.validPin(b)); });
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
