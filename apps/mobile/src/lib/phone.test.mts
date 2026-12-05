/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIraqiPhone } from './phone.ts';

test('رقم عراقي: يقبل الصيغ الشائعة ويرفض الغلط', () => {
  assert.equal(normalizeIraqiPhone('07701234567'), '07701234567');
  assert.equal(normalizeIraqiPhone('0770 123 4567'), '07701234567');
  assert.equal(normalizeIraqiPhone('+964 770 123 4567'), '07701234567');
  assert.equal(normalizeIraqiPhone('009647801234567'), '07801234567');
  assert.equal(normalizeIraqiPhone('٠٧٧٠١٢٣٤٥٦٧'), '07701234567');
  assert.equal(normalizeIraqiPhone('7501234567'), '07501234567');
  assert.equal(normalizeIraqiPhone('0770123456'), null);
  assert.equal(normalizeIraqiPhone('07101234567'), null);
  assert.equal(normalizeIraqiPhone(''), null);
});
