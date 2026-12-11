import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMau, loadMau, basicOption } from '../src/mau.js';
import { LAW } from '../src/law/index.js';

const col = (table, column, muc, loai, diem, extra = {}) => ({ module: 'Api', table, column, muc, loai, ...(diem ? { diem } : {}), ...extra });
const SNAP = {
  version: 1,
  inventory: [
    col('User', 'FullName', 'co-ban', 'Họ tên'), col('User', 'PhoneNumber', 'co-ban', 'Liên lạc (điện thoại)'), col('User', 'Email', 'co-ban', 'Liên lạc (email)'),
    col('User', 'PassportNo', 'co-ban', 'Số định danh (CCCD, CMND, hộ chiếu, BHXH, MST cá nhân)'), col('User', 'PasswordHash', 'xac-thuc', 'Mật khẩu / bí mật xác thực'),
    col('Device', 'Latitude', 'nhay-cam', 'Vị trí qua dịch vụ định vị', 'h'), col('Device', 'Longitude', 'nhay-cam', 'Vị trí qua dịch vụ định vị', 'h'),
  ],
  providers: [
    { id: 'openai', ten: 'OpenAI API', nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: 'co', modules: ['AiAgent'] },
    { id: 'zalo', ten: 'Zalo (VNG)', nhom: 'nhan-tin', quocGia: 'Việt Nam', xuyenBienGioi: 'khong', modules: ['AiAgent'] },
  ],
};

test('mẫu: tệp mẫu có nguồn Công báo; Điều 3 có trong kho', () => {
  for (const so of ['03a', '03b', '09', '10']) assert.match(loadMau(so).nguon, /congbaocdn\.chinhphu\.vn/);
  assert.match(LAW['ND356.co-ban.danh-muc'].nguyenVan, /Số điện thoại, số định danh cá nhân/);
});

test('basicOption: gắn đúng ô của Điều 3', () => {
  assert.equal(basicOption(SNAP.inventory[0]), 'Họ, chữ đệm và tên khai sinh');
  assert.equal(basicOption(SNAP.inventory[2]), 'Các thông tin khác gắn liền'); // email không có ô riêng
  assert.equal(basicOption(SNAP.inventory[3]), 'Số hộ chiếu');
});

test('Mẫu 10: tích đúng ô, đếm không trùng ô in lặp, ghi bằng chứng', () => {
  const md = renderMau('10', SNAP, { toChuc: { ten: 'Công ty A' } }, { ngay: '2026-12-08' });
  assert.match(md, /Tên tổ chức\/cá nhân \(tiếng Việt\): Công ty A/);
  assert.match(md, /☑ Họ, chữ đệm và tên khai sinh — \*từ mã nguồn: User\.FullName/);
  assert.match(md, /☑ Số điện thoại/);
  assert.match(md, /☑ Số hộ chiếu/);
  assert.match(md, /☑ Các thông tin khác gắn liền/);
  assert.match(md, /Tổng số loại dữ liệu cá nhân cơ bản: \*\*4\*\*/);
  // "Vị trí…" in 2 lần trong mẫu gốc: chỉ tích + đếm 1 lần
  assert.equal((md.match(/☑ Vị trí của cá nhân/g) ?? []).length, 1);
  assert.match(md, /☐ Vị trí của cá nhân được xác định qua dịch vụ định vị \*\(ô in lặp trong mẫu gốc\)\*/);
  assert.match(md, /Tổng số loại dữ liệu cá nhân nhạy cảm: \*\*1\*\*/);
  assert.match(md, /Chuyển dữ liệu cá nhân xuyên biên giới ☑ Có/);
  assert.doesNotMatch(md, /PasswordHash/); // bí mật xác thực không phải ô dữ liệu cá nhân của mẫu
});

test('Mẫu 09: Phần B liệt kê bên nhận ở nước ngoài, không liệt kê bên trong nước', () => {
  const md = renderMau('09', SNAP, null, { ngay: '2026-12-08' });
  const partB = md.slice(md.indexOf('PHẦN B'));
  assert.match(partB, /\| 1 \| OpenAI API \(Hoa Kỳ\) \|/);
  assert.doesNotMatch(partB, /Zalo/);
  assert.match(md, /```mermaid/);
});

test('Mẫu 10 bảng bên xử lý: MST pháp nhân đã đăng ký tại Việt Nam, nước ngoài chưa đăng ký ghi rõ, khai tay thắng', async () => {
  const prov = (id, ten, xbg = 'co') => ({ id, ten, nhom: 'llm', quocGia: 'Hoa Kỳ', xuyenBienGioi: xbg, modules: ['Api'], refs: [] });
  const snap = { version: 1, inventory: [], providers: [prov('bigquery', 'Google BigQuery', 'tuy-vung'), prov('anthropic', 'Anthropic'), prov('teams', 'Microsoft Teams', 'tuy-vung')] };
  const md = renderMau('10', snap, { benNhan: { teams: { maSoThue: '0101234567' } } }, { ngay: '2026-12-11' });
  assert.match(md, /\| Google BigQuery \(Hoa Kỳ\) \| 9000000415 \(Google Asia Pacific Pte Ltd\)/);
  assert.match(md, /\| Anthropic \(Hoa Kỳ\) \| Không có MST tại Việt Nam/);
  assert.match(md, /\| Microsoft Teams \(Hoa Kỳ\) \| 0101234567 \|/);
});
