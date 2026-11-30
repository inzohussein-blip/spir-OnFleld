/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchAction } from './matchAction.ts';

const now = new Date(2026, 10, 13, 12, 0).getTime();
const base = { my_status: null, registration_opens_at: null, ends_at: new Date(2026, 10, 13, 22, 0).toISOString(), joined_count: 4, max_players: 10 } as const;

test('مكان متاح → انضم', () => assert.deepEqual(matchAction(base, now), { kind: 'join' }));
test('مكتملة → قائمة انتظار', () => assert.deepEqual(matchAction({ ...base, joined_count: 10 }, now), { kind: 'waitlist' }));
test('منضم مسبقاً', () => assert.deepEqual(matchAction({ ...base, my_status: 'joined' }, now), { kind: 'joined' }));
test('في الانتظار', () => assert.deepEqual(matchAction({ ...base, my_status: 'waitlist' }, now), { kind: 'waiting' }));
test('انتهت', () => assert.deepEqual(matchAction({ ...base, ends_at: new Date(now - 1).toISOString() }, now), { kind: 'finished' }));

test('التسجيل يُفتح لاحقاً → عدّاد بالمللي ثانية', () => {
  const opens = new Date(now + 4 * 3600000).toISOString();
  assert.deepEqual(matchAction({ ...base, registration_opens_at: opens }, now), { kind: 'opens_later', ms: 4 * 3600000 });
});

test('موعد التسجيل مضى → انضم عادي', () => {
  const opened = new Date(now - 60000).toISOString();
  assert.deepEqual(matchAction({ ...base, registration_opens_at: opened }, now), { kind: 'join' });
});
test('ملغية → ما ينضم حتى لو منضم أو التسجيل بعده', () => {
  assert.deepEqual(matchAction({ ...base, status: 'cancelled' }, now), { kind: 'cancelled' });
  assert.deepEqual(matchAction({ ...base, status: 'cancelled', my_status: 'joined' }, now), { kind: 'cancelled' });
});

test('الانسحاب: لحد 6 ساعات قبل المباراة، والانتظار دائماً، والتراجع خلال 10 دقايق', async () => {
  const { canWithdraw } = await import('./matchAction.ts');
  const now = Date.UTC(2026, 10, 30, 12, 0);
  const at = (h: number) => new Date(now + h * 3600_000).toISOString();
  assert.equal(canWithdraw(at(7), 'joined', at(-24), now), true);
  assert.equal(canWithdraw(at(6), 'joined', at(-24), now), true);
  assert.equal(canWithdraw(at(5), 'joined', at(-24), now), false);
  assert.equal(canWithdraw(at(2), 'waitlist', at(-24), now), true);
  assert.equal(canWithdraw(at(2), 'joined', new Date(now - 5 * 60_000).toISOString(), now), true);
  assert.equal(canWithdraw(at(2), 'joined', new Date(now - 15 * 60_000).toISOString(), now), false);
});
