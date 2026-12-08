// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Đọc chữ trong .docx không cần thư viện: tự đọc ZIP (central directory) + inflate bằng zlib của Node.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

function readZipEntry(buf, name) {
  // End of central directory: chữ ký 0x06054b50, tìm từ cuối tệp.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Không phải tệp ZIP / DOCX hợp lệ');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const entryName = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (entryName === name) {
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const data = buf.subarray(localOff + 30 + lNameLen + lExtraLen, localOff + 30 + lNameLen + lExtraLen + compSize);
      return method === 0 ? data : inflateRawSync(data);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Chữ của tài liệu Word: mỗi đoạn một dòng, ô bảng ngăn bằng " | ". */
export function docxText(file) {
  const xml = readZipEntry(readFileSync(file), 'word/document.xml');
  if (!xml) throw new Error('DOCX không có word/document.xml');
  return xml.toString('utf8')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e])
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/[ \t]+\n/g, '\n');
}

export function readDocument(file) {
  if (/\.docx$/i.test(file)) return docxText(file);
  if (/\.(md|txt|markdown|html?)$/i.test(file)) return readFileSync(file, 'utf8').replace(/<[^>]+>/g, ' ');
  throw new Error(`Chưa đọc được định dạng ${file.split('.').pop()} — hỗ trợ .docx, .md, .txt, .html (PDF: chuyển sang chữ bằng pdftotext trước)`);
}
