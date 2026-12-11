import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { buildDocx, crc32, markdownBody } from '../src/docx-write.js';
import { docxText } from '../src/docx.js';
import { renderMau, loadMau } from '../src/mau.js';
import { renderForm, orgFiller } from '../src/forms.js';

const write = (buf) => {
  const f = join(mkdtempSync(join(tmpdir(), 'vi-pdpl-dx-')), 'x.docx');
  writeFileSync(f, buf);
  return f;
};

/** Đọc mọi mục trong zip, kiểm CRC của từng mục. */
function entries(buf) {
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const crc = buf.readUInt32LE(p + 14);
    const comp = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const name = buf.toString('utf8', p + 30, p + 30 + nameLen);
    const data = inflateRawSync(buf.subarray(p + 30 + nameLen, p + 30 + nameLen + comp));
    assert.equal(crc32(data), crc, `CRC sai ở ${name}`);
    out[name] = data.toString('utf8');
    p += 30 + nameLen + comp;
  }
  return out;
}

test('crc32 khớp giá trị chuẩn', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('docx: đủ các phần OOXML, CRC đúng, XML không có ký tự điều khiển', () => {
  const e = entries(buildDocx([{ md: '## Mục\n\n- A **[CẦN BỔ SUNG]**\u0007' }], { ngay: new Date('2026-12-09T00:00:00Z') }));
  for (const n of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/header1.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml']) assert.ok(e[n], `thiếu ${n}`);
  assert.doesNotMatch(e['word/document.xml'], /\u0007/);
  assert.match(e['word/document.xml'], /<w:pgSz w:w="11906" w:h="16838"\/>/, 'khổ A4');
  assert.match(e['word/document.xml'], /w:left="1701"/, 'lề trái 30 mm');
  assert.match(e['word/styles.xml'], /Times New Roman/);
  assert.match(e['word/styles.xml'], /<w:sz w:val="26"\/>/, 'cỡ chữ 13');
});

test('docx Mẫu 02a + Mẫu 10: đầu văn bản, khối ký, bỏ ghi chú soạn thảo, ô trống tô vàng', () => {
  const snap = { version: 1, inventory: [], providers: [] };
  const kb = { toChuc: { ten: 'Công ty TNHH Mẫu' } };
  const buf = buildDocx([
    { md: renderForm('02a', orgFiller(kb)), form: loadMau('02a') },
    { md: renderMau('10', snap, kb), form: loadMau('10') },
  ], { toChuc: 'Công ty TNHH Mẫu' });
  const xml = entries(buf)['word/document.xml'];
  const text = docxText(write(buf));
  assert.match(text, /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/);
  assert.match(text, /Độc lập - Tự do - Hạnh phúc/);
  assert.match(text, /CÔNG TY TNHH MẪU/, 'tên tổ chức ở đầu văn bản');
  assert.match(text, /Công ty TNHH Mẫu xin gửi/, 'lời mở đầu điền tên tổ chức');
  assert.match(text, /Kính gửi: Cơ quan chuyên trách/);
  assert.match(text, /TM\. TỔ CHỨC, DOANH NGHIỆP/);
  assert.match(text, /Mẫu số 10/);
  assert.doesNotMatch(text, /Sinh bởi vi-pdpl|BẢN NHÁP|Còn \d+ ô/, 'văn bản nộp không chứa ghi chú soạn thảo');
  assert.match(xml, /<w:highlight w:val="yellow"\/>[^]*?\[CẦN BỔ SUNG\]/);
  assert.equal((xml.match(/w:type="page"/g) ?? []).length, 1, 'một ngắt trang giữa hai mẫu');
  // Mẫu 10 gốc không có khối ký: không tự thêm
  assert.equal((text.match(/Ký, ghi rõ họ tên/g) ?? []).length, 1);
});

test('docx: sơ đồ mermaid ⇒ bảng Từ / Đến, bảng Markdown ⇒ bảng Word có dòng tiêu đề lặp', () => {
  const md = [
    '- Luồng', '', '    ```mermaid', '    flowchart LR', '      Api["Api/Ai"]', '      openai["OpenAI API<br/>Hoa Kỳ"]', '      Api --> openai', '    ```',
    '', '| STT | Tên |', '|---|---|', '| 1 | OpenAI **[CẦN BỔ SUNG]** |',
  ].join('\n');
  const xml = markdownBody(md);
  assert.match(xml, /Từ \(hệ thống\)/);
  assert.match(xml, /OpenAI API — Hoa Kỳ/);
  assert.doesNotMatch(xml, /flowchart|-->/);
  assert.match(xml, /<w:tblHeader\/>/);
  assert.equal((xml.match(/<w:tbl>/g) ?? []).length, 2);
});

test('docx: đọc lại được bằng check-doc (vòng kín ghi → đọc)', () => {
  const md = renderMau('10', { version: 1, inventory: [], providers: [] }, null);
  const text = docxText(write(buildDocx([{ md, form: loadMau('10') }])));
  assert.match(text, /Nội dung quy định về việc lưu trữ dữ liệu cá nhân/);
  assert.match(text, /\[CẦN BỔ SUNG\]/);
});

// ── Khung kẻ ô như Mẫu 09 / 10 gốc, và bản nộp (--final) ───────────────────────────
import { markdownFrame, finalizeMarkdown } from '../src/docx-write.js';

test('khung kẻ ô: số mục sang cột trái, tiêu đề là hàng tô nền trải hai cột, bảng lồng nằm trong ô của mục đứng trước', () => {
  const xml = markdownFrame([
    '## PHẦN A. HỒ SƠ', '### I. THÔNG TIN CƠ BẢN', '',
    '- **1a** Tên tổ chức (nước ngoài): …',
    '- **8** Bộ phận bảo vệ dữ liệu', '  - **8.2** Cá nhân cung cấp dịch vụ', '',
    '  | TT | Họ và tên |', '  |---|---|', '  |  |  |',
    '- ☑ Họ, chữ đệm và tên',
  ].join('\n'));
  assert.equal((xml.match(/<w:gridSpan w:val="2"\/>/g) ?? []).length, 2, 'hai hàng tiêu đề trải hai cột');
  assert.match(xml, /<w:tblBorders>/);
  assert.match(xml, /<w:t xml:space="preserve">1a<\/w:t>/, 'số mục 1a ở ô riêng');
  assert.match(xml, /<w:t xml:space="preserve">8\.2<\/w:t>/);
  assert.equal((xml.match(/<w:tbl>/g) ?? []).length, 2, 'một bảng khung + một bảng lồng');
  assert.doesNotMatch(xml, /\*\*|\[CẦN/);
});

test('--final: ô trống thành dòng chấm, bỏ chữ do máy thêm, giữ ô tích; bản nháp vẫn tô vàng', () => {
  const md = [
    '- **1** Tên tổ chức: **[CẦN BỔ SUNG]**',
    '  - ☑ Số điện thoại — *từ mã nguồn: Employee.Phone*',
    '  - ☑ Vị trí *(ô in lặp trong mẫu gốc)*',
    '  *Theo mã nguồn (máy đọc, cần xác nhận):* 33 bảng chỉ xóa mềm.',
    '- Địa chỉ: **[CẦN BỔ SUNG]**',
  ].join('\n');
  const f = finalizeMarkdown(md);
  assert.doesNotMatch(f, /CẦN BỔ SUNG|từ mã nguồn|in lặp|Theo mã nguồn/);
  assert.equal((f.match(/…{10,}/g) ?? []).length, 2);
  assert.match(f, /☑ Số điện thoại/);
  assert.match(f, /☑ Vị trí/);

  const snap = { version: 1, inventory: [], providers: [] };
  const draft = entries(buildDocx([{ md: renderMau('10', snap, null), form: loadMau('10') }]))['word/document.xml'];
  const final = entries(buildDocx([{ md: renderMau('10', snap, null), form: loadMau('10') }], { final: true }))['word/document.xml'];
  assert.match(draft, /<w:highlight w:val="yellow"\/>/);
  assert.doesNotMatch(final, /<w:highlight/);
  assert.doesNotMatch(final, /CẦN BỔ SUNG/);
});

test('đầu mẫu thông báo: có đường kẻ, "Số" cùng hàng với ngày tháng; Mẫu 09 / 10 dùng khung, mẫu thông báo không', () => {
  const kb = { toChuc: { ten: 'Công ty ABC' } };
  const xml = entries(buildDocx([
    { md: renderForm('02a', orgFiller(kb)), form: loadMau('02a') },
    { md: renderMau('10', { version: 1, inventory: [], providers: [] }, kb), form: loadMau('10') },
  ], { toChuc: 'Công ty ABC' }))['word/document.xml'];
  assert.match(xml, /_{8,}/, 'đường kẻ dưới tên tổ chức / tiêu ngữ');
  const frames = (xml.match(/<w:tblBorders>[^]*?w:sz="6"/g) ?? []).length;
  assert.equal(frames, 1, 'chỉ Mẫu 10 là bảng khung kẻ viền đậm');
});
