import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanText, mask } from '../src/scan.js';
import { DETECTORS } from '../src/detectors.js';
import { LAW } from '../src/law/index.js';

const ids = (t, o) => scanText(t, o).map((f) => f.id);

test('CCCD: nhận mã tỉnh hợp lệ, bỏ dãy 12 số không phải CCCD', () => {
  assert.deepEqual(ids('cccd = "079203001234"'), ['PD01']);
  assert.deepEqual(ids('orderId = 999203001234'), []); // mã tỉnh 999 không tồn tại
  assert.deepEqual(ids('x = 000000000000'), []);
  assert.deepEqual(ids('amount = 1.079203001234'), []); // phần thập phân
});

test('Giá trị luôn bị che khi in', () => {
  const [f] = scanText('079203001234');
  assert.equal(f.value, '07••••••••34');
  assert.ok(!JSON.stringify(scanText('sdt 0912345678')).includes('0912345678'));
  assert.equal(mask('abc'), '•••');
});

test('Số điện thoại di động, kể cả có dấu cách và +84', () => {
  assert.deepEqual(ids('Liên hệ 0912 345 678'), ['PD03']);
  assert.deepEqual(ids('"+84912345678"'), ['PD03']);
  assert.deepEqual(ids('0212345678'), []); // không phải đầu số di động
});

test('CMND, số tài khoản, MST chỉ báo khi có nhãn', () => {
  assert.deepEqual(ids('123456789'), []);
  assert.deepEqual(ids('cmnd: 123456789'), ['PD02']);
  assert.deepEqual(ids('bankAccount = "1903456789012"'), ['PD05']);
  assert.deepEqual(ids('maSoThue: "0312345678"'), ['PD06']);
});

test('Email mẫu không báo, email thật báo', () => {
  assert.deepEqual(ids('a@example.com'), []);
  assert.deepEqual(ids('nguyen.van.a@congty.vn'), ['PD04']);
});

test('Ghi log dữ liệu cá nhân / token', () => {
  assert.deepEqual(ids('_logger.LogInformation("Login {Password}", request.password);'), ['PD10']);
  assert.deepEqual(ids('console.log(user.accessToken)'), ['PD10']);
  assert.deepEqual(ids('wss://host/hub?id=1&access_token=eyJ'), ['PD11']);
});

test('Trường nhạy cảm trong entity', () => {
  assert.deepEqual(ids('public string BloodType { get; set; }'), ['PD20']);
  assert.deepEqual(ids('ton_giao NVARCHAR(50)'), ['PD20']);
});

test('Bỏ qua theo mã quy tắc hoặc giá trị', () => {
  assert.deepEqual(ids('0912345678', { ignore: ['PD03'] }), []);
  assert.deepEqual(ids('0912345678', { ignore: ['0912345678'] }), []);
});

test('Mọi căn cứ của quy tắc đều có trong kho điều khoản', () => {
  for (const d of DETECTORS) for (const k of d.canCu) assert.ok(LAW[k], `${d.id} trỏ tới ${k} không có trong kho`);
});
