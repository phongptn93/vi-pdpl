import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffSnapshots } from '../src/snapshot.js';
import { buildHoSo, lawPoints, flowDiagram } from '../src/ho-so.js';
import { LAW } from '../src/law/index.js';

const col = (table, column, muc, loai, diem) => ({ module: 'Api', table, column, muc, loai, ...(diem ? { diem } : {}) });
const prov = (id, xuyenBienGioi, modules = ['Api'], quocGia = 'Hoa Kỳ') => ({ id, ten: id, nhom: 'llm', quocGia, xuyenBienGioi, modules });

const BASE = {
  version: 1,
  inventory: [col('User', 'Email', 'co-ban', 'Liên lạc (email)'), col('User', 'PasswordHash', 'xac-thuc', 'Mật khẩu'), col('Device', 'Latitude', 'nhay-cam', 'Vị trí', 'h')],
  providers: [prov('zalo', 'khong', ['Api'], 'Việt Nam'), prov('openai', 'co')],
};

test('diff: không đổi gì ⇒ không có mục', () => {
  assert.deepEqual(diffSnapshots(BASE, structuredClone(BASE)).items, []);
});

test('diff: thêm nhà cung cấp nước ngoài ⇒ phải cập nhật hồ sơ, kèm căn cứ NĐ 356 Điều 20', () => {
  const cur = structuredClone(BASE);
  cur.providers.push(prov('gemini', 'co'));
  const { items } = diffSnapshots(BASE, cur);
  assert.equal(items.length, 1);
  assert.equal(items[0].muc, 'can-cap-nhat');
  assert.ok(items[0].canCu.includes('ND356.dgtd.cap-nhat'));
  for (const k of items[0].canCu) assert.ok(LAW[k], k);
});

test('diff: loại nhạy cảm MỚI ⇒ cập nhật; thêm cột cùng loại đã khai ⇒ chỉ cần xem', () => {
  const cur = structuredClone(BASE);
  cur.inventory.push(col('Employee', 'BankAccountNumber', 'nhay-cam', 'Tài chính', 'k'));
  cur.inventory.push(col('Device', 'Longitude', 'nhay-cam', 'Vị trí', 'h'));
  const muc = diffSnapshots(BASE, cur).items.map((i) => `${i.muc}:${i.noiDung}`);
  assert.ok(muc.some((m) => m.startsWith('can-cap-nhat:Loại dữ liệu nhạy cảm mới (điểm k')));
  assert.ok(muc.some((m) => m.startsWith('can-xem:Thêm cột nhạy cảm cùng loại')));
  assert.ok(muc.some((m) => m.startsWith('ghi-nhan:Bảng mới')));
});

test('diff: nhà cung cấp đã có được dùng thêm ở module khác ⇒ cần xem (mục đích mới?)', () => {
  const cur = structuredClone(BASE);
  cur.providers.find((p) => p.id === 'openai').modules.push('Ticket');
  const { items } = diffSnapshots(BASE, cur);
  assert.equal(items[0].muc, 'can-xem');
  assert.match(items[0].noiDung, /Ticket/);
});

test('diff: dịch vụ trong nước mới chỉ ghi nhận; bỏ dịch vụ ⇒ ghi nhận', () => {
  const cur = structuredClone(BASE);
  cur.providers = [prov('zalo', 'khong', ['Api'], 'Việt Nam'), prov('vnpt-sms', 'khong', ['Api'], 'Việt Nam')];
  const muc = diffSnapshots(BASE, cur).items.map((i) => i.muc).sort();
  assert.deepEqual(muc, ['ghi-nhan', 'ghi-nhan']);
});

test('lawPoints: đủ điểm a–g (Điều 19) và a–i (Điều 18) từ nguyên văn', () => {
  assert.deepEqual(lawPoints('ND356.dgtd-xu-ly.noi-dung-bao-cao', '3.').map((p) => p.diem), ['a', 'b', 'c', 'd', 'đ', 'e', 'g']);
  assert.deepEqual(lawPoints('ND356.xuyen-bien-gioi.noi-dung-bao-cao', '3.').map((p) => p.diem), ['a', 'b', 'c', 'd', 'đ', 'e', 'g', 'h', 'i']);
});

test('ho-so: có đủ mục, điền loại dữ liệu + sơ đồ, đánh dấu chỗ người phải viết', () => {
  const md = buildHoSo(BASE, { loai: 'xuyen-bien-gioi', toChuc: 'Công ty A', ngay: '2026-12-08' });
  assert.equal((md.match(/^## [a-zđ]\) /gm) ?? []).length, 9);
  assert.match(md, /Công ty A/);
  assert.match(md, /Vị trí \| Nhạy cảm \(NĐ 356 Đ4 k1 điểm h\)/);
  assert.match(md, /```mermaid/);
  assert.match(md, /\| openai \| Hoa Kỳ \|/);
  assert.match(md, /\[CẦN BỔ SUNG\]/);
  assert.doesNotMatch(md, /chưa có trong kho/);
});

test('flowDiagram: chỉ nước ngoài khi yêu cầu', () => {
  assert.doesNotMatch(flowDiagram(BASE, true), /zalo/);
  assert.match(flowDiagram(BASE, false), /zalo/);
});
