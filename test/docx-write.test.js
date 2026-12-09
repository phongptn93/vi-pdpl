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
