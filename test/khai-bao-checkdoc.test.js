import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { diffSnapshots, detectRenames } from '../src/snapshot.js';
import { skeleton, mergeSkeleton, missingRecipients, filled } from '../src/khai-bao.js';
import { buildHoSo } from '../src/ho-so.js';
import { checkDoc, latestDate } from '../src/check-doc.js';
import { readDocument } from '../src/docx.js';

const col = (table, column, muc = 'co-ban', loai = 'Liên lạc', diem) => ({ module: 'Api', table, column, muc, loai, ...(diem ? { diem } : {}) });
const prov = (id, ten, xuyenBienGioi = 'co', quocGia = 'Hoa Kỳ') => ({ id, ten, nhom: 'llm', quocGia, xuyenBienGioi, modules: ['AiAgent'] });
const SNAP = {
  version: 1,
  inventory: [col('User', 'Email'), col('User', 'FullName', 'co-ban', 'Họ tên'), col('Device', 'Latitude', 'nhay-cam', 'Vị trí qua dịch vụ định vị', 'h')],
  providers: [prov('openai', 'OpenAI API'), prov('zalo', 'Zalo (VNG)', 'khong', 'Việt Nam')],
};

test('diff: bảng đổi tên không tính là bảng mới / cột mới', () => {
  const base = { version: 1, inventory: [col('ActivityLog', 'UserAgent', 'nhay-cam', 'Theo dõi', 'l'), col('ActivityLog', 'IpAddress')], providers: [] };
  const cur = { version: 1, inventory: [col('ActivityLogs', 'UserAgent', 'nhay-cam', 'Theo dõi', 'l'), col('ActivityLogs', 'IpAddress')], providers: [] };
  const d = diffSnapshots(base, cur);
  assert.deepEqual(d.renames, { 'Api.ActivityLogs': 'Api.ActivityLog' });
  assert.deepEqual(d.columnsAdded, []);
  assert.deepEqual(d.items.map((i) => i.muc), ['ghi-nhan']);
  assert.match(d.items[0].noiDung, /Api: ActivityLog → ActivityLogs/);
});

test('detectRenames: tên khác hẳn hoặc cột khác hẳn ⇒ không phải đổi tên', () => {
  const cols = { 'Api.Order': new Set(['Email']), 'Api.Customer': new Set(['Email']), 'Api.Orders': new Set(['Phone', 'Address']) };
  assert.equal(detectRenames(['Api.Order'], ['Api.Customer'], (t) => cols[t]).size, 0);
  assert.equal(detectRenames(['Api.Order'], ['Api.Orders'], (t) => cols[t]).size, 0);
});

test('khai-bao: khung có bên nhận nước ngoài; gộp không ghi đè phần đã điền', () => {
  const s = skeleton(SNAP);
  assert.deepEqual(Object.keys(s.benNhan), ['openai']);
  const filledKb = { ...s, toChuc: { ...s.toChuc, ten: 'Công ty A' } };
  const snap2 = { ...SNAP, providers: [...SNAP.providers, prov('gemini', 'Google Gemini API')] };
  const merged = mergeSkeleton(filledKb, skeleton(snap2));
  assert.equal(merged.toChuc.ten, 'Công ty A');
  assert.deepEqual(Object.keys(merged.benNhan).sort(), ['gemini', 'openai']);
  assert.deepEqual(missingRecipients(snap2, merged).map((p) => p.id).sort(), ['gemini', 'openai']);
  assert.equal(filled(merged.benNhan.openai.duLieuGuiDi), false);
  assert.equal(merged.benNhan.openai.vungXuLy, 'Hoa Kỳ'); // vùng đã biết thì điền sẵn
});

test('ho-so: điền từ khai báo, giảm chỗ [CẦN BỔ SUNG]', () => {
  const blank = buildHoSo(SNAP, { loai: 'xuyen-bien-gioi', ngay: '2026-12-08' });
  const kb = skeleton(SNAP);
  kb.toChuc.ten = 'Công ty A';
  kb.nhanSuBaoVe = { boPhan: 'Pháp chế', nguoiPhuTrach: 'Nguyễn Văn B', chucVu: 'Trưởng phòng', dienThoai: '0900000000', email: 'dpo@example.com', quyetDinh: 'QĐ 01/2026' };
  kb.benNhan.openai = { ...kb.benNhan.openai, duLieuGuiDi: 'Nội dung chat, tên người gửi', mucDich: 'Trả lời câu hỏi' };
  kb.dongY = 'Điều khoản sử dụng, bấm đồng ý khi đăng nhập';
  const full = buildHoSo(SNAP, { loai: 'xuyen-bien-gioi', ngay: '2026-12-08', khaiBao: kb });
  const count = (s) => s.split('[CẦN BỔ SUNG]').length - 1;
  assert.ok(count(full) < count(blank), `${count(full)} < ${count(blank)}`);
  assert.match(full, /\| OpenAI API \| Hoa Kỳ \| AiAgent \| Nội dung chat, tên người gửi \| Trả lời câu hỏi \|/);
  assert.match(full, /\| Người phụ trách \| Nguyễn Văn B \|/);
});

test('check-doc: phát hiện thiếu mục, NĐ 13, bên nhận không khai, dữ liệu nhạy cảm không khai, hồ sơ cũ', () => {
  const doc = `HỒ SƠ ĐÁNH GIÁ TÁC ĐỘNG XỬ LÝ DỮ LIỆU CÁ NHÂN
Căn cứ Nghị định 13/2023/NĐ-CP. Ngày 01/03/2026.
Bên kiểm soát: Công ty A, địa chỉ 1 Lê Lợi, điện thoại 0900000000.
Mục đích: quản lý nhân sự. Loại dữ liệu: họ tên, email. Sơ đồ luồng: xem hình 1.
Sự đồng ý: ký khi vào làm. Thời hạn lưu: 5 năm.
Rủi ro: lộ dữ liệu; giảm thiểu bằng đào tạo nhân viên.`;
  const r = checkDoc(doc, { snap: SNAP, today: new Date(2026, 11, 8) });
  assert.equal(r.loai, 'xu-ly');
  const dat = Object.fromEntries(r.sections.map((s) => [s.diem, s.dat]));
  assert.deepEqual(dat, { a: true, b: false, c: true, d: true, đ: false, e: false, g: true });
  const msgs = r.issues.map((i) => i.noiDung).join('\n');
  assert.match(msgs, /Nghị định 13\/2023/);
  assert.match(msgs, /OpenAI API/);
  assert.match(msgs, /điểm h/);
  assert.match(msgs, /quá chu kỳ cập nhật 06 tháng/);
  assert.doesNotMatch(msgs, /Zalo/); // trong nước: không đòi khai xuyên biên giới
});

test('check-doc: bản nháp chưa điền KHÔNG được chấm đạt nhờ tiêu đề nguyên văn luật', () => {
  const draft = buildHoSo({ ...SNAP, providers: [] , inventory: [] }, { loai: 'xu-ly', ngay: '2026-12-08' });
  const r = checkDoc(draft, { today: new Date(2026, 11, 8) });
  const dat = r.sections.filter((s) => s.dat).map((s) => s.diem);
  assert.ok(dat.length <= 2, `chỉ được đạt tối đa 2 mục máy tự điền, đang đạt: ${dat.join(',')}`);
  assert.ok(r.issues.some((i) => /CẦN BỔ SUNG/.test(i.noiDung)));
});

test('check-doc: bản nháp THEO MẪU 10 chưa điền cũng không được đạt, không báo "quá 6 tháng" vì ngày của NĐ 356', async () => {
  const { renderMau } = await import('../src/mau.js');
  const draft = renderMau('10', { ...SNAP, providers: [] }, null, { ngay: '2026-12-08' });
  const r = checkDoc(draft, { loai: 'xu-ly', today: new Date(2026, 11, 8) });
  const dat = r.sections.filter((s) => s.dat).map((s) => s.diem);
  assert.ok(dat.length <= 2, `mẫu trống chỉ được đạt tối đa 2 mục (máy điền), đang đạt: ${dat.join(',')}`);
  assert.ok(!r.issues.some((i) => /06 tháng/.test(i.noiDung)), 'không lấy ngày 31/12/2025 trong lời dẫn của mẫu');
});

test('latestDate: đọc cả dd/mm/yyyy và "ngày … tháng … năm …"', () => {
  assert.equal(latestDate('ngày 5 tháng 9 năm 2026; 01/03/2026').toISOString().slice(0, 10), new Date(2026, 8, 5).toISOString().slice(0, 10));
  assert.equal(latestDate('không có ngày'), null);
});

/** Dựng một .docx tối thiểu (ZIP 1 mục, nén deflate) để kiểm bộ đọc. */
function makeDocx(xmlBody) {
  const name = Buffer.from('word/document.xml');
  const raw = Buffer.from(`<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${xmlBody}</w:body></w:document>`);
  const data = deflateRawSync(raw);
  const crc = crc32(raw);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(0, 42);
  const cdOffset = local.length + name.length + data.length;
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12); eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, name, data, central, name, eocd]);
}

test('docx: đọc chữ tiếng Việt, đoạn, ô bảng, ký tự thoát', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vi-pdpl-docx-'));
  const f = join(dir, 'ho-so.docx');
  writeFileSync(f, makeDocx('<w:p><w:r><w:t>Hồ sơ đánh giá tác động</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Bên nhận</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>OpenAI &amp; Claude</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'));
  const text = readDocument(f);
  assert.match(text, /Hồ sơ đánh giá tác động\n/);
  assert.match(text, /Bên nhận\n \| OpenAI & Claude/);
});
