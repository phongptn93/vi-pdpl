// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Ghi .docx không cần gói ngoài: Markdown của vi-pdpl (dpia, incident, biểu mẫu) ⇒ WordprocessingML, đóng gói zip.
//
// Thể thức theo Nghị định 30/2020/NĐ-CP (văn bản hành chính): khổ A4, Times New Roman, cỡ 13, lề trên / dưới 20 mm,
// trái 30 mm, phải 20 mm, số trang ở giữa đầu trang từ trang 2. Đầu văn bản (quốc hiệu, tiêu ngữ, kính gửi) và khối ký
// lấy từ JSON mẫu — bản Markdown không có phần này.
//
// Bản .docx là văn bản để nộp: bỏ ghi chú soạn thảo (khối "> Sinh bởi vi-pdpl…") và dòng đếm ô cuối mẫu; ô
// [CẦN BỔ SUNG] được tô vàng để người khai thấy chỗ còn trống.
import { deflateRawSync } from 'node:zlib';

// ─── zip ───────────────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Đóng gói zip (deflate). `date` cố định ⇒ cùng nội dung cho cùng tệp (test, diff được). */
export function zip(entries, date = new Date()) {
  const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const comp = deflateRawSync(raw);
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6); // tên tệp UTF-8
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(dosTime, 10);
    head.writeUInt16LE(dosDate, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(comp.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(nameBuf.length, 26);
    head.writeUInt16LE(0, 28);
    locals.push(head, nameBuf, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(dosTime, 12);
    cen.writeUInt16LE(dosDate, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20);
    cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

// ─── WordprocessingML ──────────────────────────────────────────────────────────

const xml = (s) => String(s)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TODO_RE = /\[CẦN BỔ SUNG\]/;
const SZ = { body: 26, table: 24, small: 22, title: 28, motto: 26, nation: 24 };

/** Một run chữ. opts: b, i, u, code, hl, sz, caps. */
function run(text, o = {}) {
  const pr = [
    o.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '',
    o.b ? '<w:b/><w:bCs/>' : '', o.i ? '<w:i/><w:iCs/>' : '', o.u ? '<w:u w:val="single"/>' : '',
    o.caps ? '<w:caps/>' : '',
    o.hl ? '<w:highlight w:val="yellow"/>' : '',
    o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '',
  ].join('');
  return text.split('\n').map((part, k) => `${k ? '<w:r><w:br/></w:r>' : ''}<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(part)}</w:t></w:r>`).join('');
}

/** Chữ Markdown nội dòng: **đậm**, *nghiêng*, `mã`, <br>; [CẦN BỔ SUNG] tô vàng. */
function inline(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+?\*\*|\*[^*\s][^*]*?\*|`[^`]+`|<br\s*\/?>)/g;
  let last = 0;
  const plain = (s, o) => {
    // tách riêng cụm [CẦN BỔ SUNG] để chỉ tô vàng đúng cụm đó
    s.split(/(\[CẦN BỔ SUNG\])/).filter(Boolean).forEach((p) => out.push(run(p, { ...o, hl: TODO_RE.test(p) || o.hl })));
  };
  for (const m of text.matchAll(re)) {
    if (m.index > last) plain(text.slice(last, m.index), base);
    const t = m[0];
    if (/^<br/.test(t)) out.push('<w:r><w:br/></w:r>');
    else if (t.startsWith('**')) plain(t.slice(2, -2), { ...base, b: true });
    else if (t.startsWith('`')) out.push(run(t.slice(1, -1), { ...base, code: true }));
    else plain(t.slice(1, -1), { ...base, i: true });
    last = m.index + t.length;
  }
  if (last < text.length) plain(text.slice(last), base);
  return out.join('');
}

/** Đoạn văn. o: jc (left|center|right|both), ind (twip), hanging, before, after, keepNext, style, pageBreakBefore. */
function para(runs, o = {}) {
  const pr = [
    o.style ? `<w:pStyle w:val="${o.style}"/>` : '',
    o.keepNext ? '<w:keepNext/>' : '',
    o.pageBreakBefore ? '<w:pageBreakBefore/>' : '',
    o.before != null || o.after != null ? `<w:spacing${o.before != null ? ` w:before="${o.before}"` : ''}${o.after != null ? ` w:after="${o.after}"` : ''}/>` : '',
    o.ind || o.hanging ? `<w:ind w:left="${o.ind ?? 0}"${o.hanging ? ` w:hanging="${o.hanging}"` : ''}/>` : '',
    o.jc ? `<w:jc w:val="${o.jc}"/>` : '',
  ].join('');
  return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${runs}</w:p>`;
}

const wrap = (x) => ({ xml: x });
const CELL_BORDER ='<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>';

/** Bảng. rows: mảng mảng chuỗi Markdown; header: dòng đầu là tiêu đề. */
function table(rows, { header = true, ind = 0, borders = true, widths = null } = {}) {
  const n = Math.max(...rows.map((r) => r.length));
  if (!widths) {
    // Cột rộng theo độ dài chữ trung bình (kẹp 8..60 ký tự) thay vì chia đều: cột nhãn ngắn không chiếm chỗ của cột nội dung dài.
    const len = (v) => (Array.isArray(v) ? 0 : String(v ?? '').length);
    const w = Array.from({ length: n }, (_, k) => Math.min(60, Math.max(8, rows.reduce((s, r) => s + len(r[k]), 0) / rows.length)));
    const sum = w.reduce((a, b) => a + b, 0);
    widths = w.map((x) => Math.round((x / sum) * 9000));
  }
  const tblPr = `<w:tblPr><w:tblW w:w="${5000}" w:type="pct"/>${ind ? `<w:tblInd w:w="${ind}" w:type="dxa"/>` : ''}${borders
    ? '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>'
    : ''}<w:tblLayout w:type="autofit"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
  const grid = `<w:tblGrid>${Array.from({ length: n }, (_, k) => `<w:gridCol w:w="${widths?.[k] ?? Math.floor(9000 / n)}"/>`).join('')}</w:tblGrid>`;
  const trs = rows.map((r, ri) => {
    const isHead = header && ri === 0;
    const cells = Array.from({ length: n }, (_, k) => {
      const v = r[k] ?? '';
      const parts = Array.isArray(v) ? v : [v];
      // chuỗi = Markdown trong ô; { xml } = đoạn đã dựng sẵn (đầu văn bản, khối ký)
      const ps = parts.map((p) => (typeof p === 'string'
        ? para(inline(p, { sz: SZ.table, b: isHead }), { jc: isHead ? 'center' : undefined, before: 40, after: 40 })
        : p.xml)).join('');
      const w = widths?.[k] ? `<w:tcW w:w="${widths[k]}" w:type="dxa"/>` : '';
      return `<w:tc><w:tcPr>${w}${borders ? '' : CELL_BORDER}${isHead && borders ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>' : ''}<w:vAlign w:val="${isHead ? 'center' : 'top'}"/></w:tcPr>${ps || '<w:p/>'}</w:tc>`;
    }).join('');
    return `<w:tr>${isHead ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells}</w:tr>`;
  }).join('');
  return `<w:tbl>${tblPr}${grid}${trs}</w:tbl>`;
}

/** Sơ đồ mermaid flowchart (luồng dữ liệu) ⇒ bảng "Từ | Đến": Word không vẽ được mermaid. */
function mermaidToTable(src, ind) {
  const label = new Map();
  for (const m of src.matchAll(/(\w+)\["([^"]*)"\]/g)) label.set(m[1], m[2].replace(/<br\s*\/?>/g, ' — '));
  const edges = [...src.matchAll(/^\s*(\w+)\s*-->\s*(\w+)/gm)].map((m) => [label.get(m[1]) ?? m[1], label.get(m[2]) ?? m[2]]);
  if (!edges.length) return '';
  return table([['Từ (hệ thống)', 'Đến (bên nhận)'], ...edges], { ind });
}

/** Căn đều hai bên như văn bản hành chính — trừ dòng có tên kỹ thuật dài (Bảng.Cột, `mã`): Word giãn khoảng trắng rất xấu. */
const jcFor = (text) => (/`|\b\w+\.\w{3,}\b|\S{28,}|…{3,}|\.{6,}/.test(text) ? undefined : 'both');
const isTableLine = (l) => /^\s*\|.*\|\s*$/.test(l);
const splitRow = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
const LIST_RE = /^(\s*)- (.*)$/;
const INDENT = 360; // twip cho mỗi cấp danh sách

/**
 * Markdown của vi-pdpl ⇒ danh sách khối. Dùng chung cho hai kiểu dựng: đoạn văn thường (markdownBody) và bảng kẻ khung
 * như Mẫu 09 / 10 gốc (markdownFrame). Bỏ H1, ghi chú soạn thảo ("> …"), dòng đếm ô cuối mẫu.
 */
function parseBlocks(md) {
  const lines = md.replace(/\r/g, '').split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^# /.test(line)) continue; // tiêu đề mẫu dựng lại từ JSON
    if (/^\s*>/.test(line)) continue; // ghi chú soạn thảo
    if (trimmed === '---') {
      // "---" ngay trước dòng "Còn N ô [CẦN BỔ SUNG]" là phần đếm cuối mẫu: bỏ cả hai
      if (/^Còn \*\*\d+\*\* ô/.test(lines[i + 1] ?? '')) { i++; continue; }
      blocks.push({ type: 'break' });
      continue;
    }
    if (/^Còn \*\*\d+\*\* ô/.test(trimmed)) continue;
    const indent = line.length - line.trimStart().length;
    if (/^```/.test(trimmed)) {
      const lang = trimmed.slice(3).trim();
      const body = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i]);
      blocks.push({ type: lang === 'mermaid' ? 'mermaid' : 'code', indent, body });
      continue;
    }
    if (isTableLine(line)) {
      const rows = [];
      while (i < lines.length && isTableLine(lines[i])) {
        if (!/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(lines[i])) rows.push(splitRow(lines[i]));
        i++;
      }
      i--;
      blocks.push({ type: 'table', indent, rows });
      continue;
    }
    const h = /^(#{2,6})\s+(.*)$/.exec(line);
    if (h) { blocks.push({ type: 'heading', level: h[1].length, text: h[2] }); continue; }
    const li = LIST_RE.exec(line);
    if (li) { blocks.push({ type: 'item', level: Math.floor(li[1].length / 2), text: li[2] }); continue; }
    // Dòng nối (thụt lề) thuộc mục danh sách phía trên: hướng dẫn nghiêng, đoạn văn bản.
    blocks.push({ type: 'para', indent, text: trimmed });
  }
  return blocks;
}

const PAGE_BREAK = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

/** Thân Markdown ⇒ chuỗi XML đoạn văn (bỏ H1, ghi chú soạn thảo, dòng đếm ô). */
export function markdownBody(md) {
  const out = [];
  let lastIndent = 0;
  for (const b of parseBlocks(md)) {
    switch (b.type) {
      case 'break': out.push(PAGE_BREAK); break;
      case 'mermaid': out.push(mermaidToTable(b.body.join('\n'), Math.round(b.indent / 2) * INDENT), para('', { after: 0 })); break;
      case 'code': b.body.forEach((l) => out.push(para(run(l, { code: true, sz: SZ.small }), { ind: Math.round(b.indent / 2) * INDENT, before: 0, after: 0 }))); break;
      case 'table': out.push(table(b.rows, { ind: Math.round(b.indent / 2) * INDENT }), para('', { after: 0, before: 0 })); break;
      case 'heading': out.push(para(inline(b.text, { b: true, i: b.level >= 4 }), { style: b.level === 2 ? 'Heading1' : 'Heading2', keepNext: true })); break;
      case 'item': {
        lastIndent = b.level;
        let text = b.text;
        // "- **1** Tên tổ chức…" / "- ☐ Bên…": số mục hoặc ô tích đã đứng đầu, không thêm gạch
        const marker = /^(\*\*[\w.]+\*\*|[☑☐]|[a-zđ]\)|\d+(\.\d+)*\.?\s)/.test(text) ? '' : '- ';
        if (/^\*(\(.*\))\*$/.test(text.trim())) text = text.trim(); // dòng hướng dẫn nghiêng
        out.push(para(run(marker) + inline(text), { ind: (b.level + 1) * INDENT, hanging: marker ? 200 : 0, before: 60, after: 0, jc: jcFor(text) }));
        break;
      }
      default: {
        const level = b.indent ? Math.max(0, Math.floor(b.indent / 2)) : 0;
        out.push(para(inline(b.text), { ind: b.indent ? Math.max(level, lastIndent) * INDENT + INDENT : 0, before: 40, after: 0, jc: jcFor(b.text) }));
      }
    }
  }
  return out.join('');
}

const FRAME_BORDER = '<w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>';
const NUM_W = 1000; // cột số mục (twip)
const BODY_W = 8000;

/** Một ô: các đoạn XML; ô kết thúc bằng bảng lồng phải có thêm một đoạn trống (quy định của WordprocessingML). */
const cellXml = (paras, tcPr = '') => {
  const body = paras.length ? paras.join('') : '<w:p/>';
  return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${/<\/w:tbl>$/.test(body) ? `${body}<w:p/>` : body}</w:tc>`;
};

/**
 * Thân Markdown ⇒ bảng kẻ khung như Mẫu 09 / 10 gốc: một bảng viền đen, cột trái là số mục (1, 1a, 8.1…), cột phải là nội dung;
 * tiêu đề phần / mục là hàng tô nền trải hai cột; hướng dẫn, bảng lồng, sơ đồ nằm trong ô của mục đứng trước.
 */
export function markdownFrame(md) {
  const parts = [];
  let rows = [];
  const flush = () => {
    if (!rows.length) return;
    const grid = `<w:tblGrid><w:gridCol w:w="${NUM_W}"/><w:gridCol w:w="${BODY_W}"/></w:tblGrid>`;
    const pr = `<w:tblPr><w:tblW w:w="5000" w:type="pct"/>${FRAME_BORDER}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>`;
    const trs = rows.map((r) => (r.span
      ? `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cellXml([r.span], `<w:gridSpan w:val="2"/><w:shd w:val="clear" w:color="auto" w:fill="${r.fill}"/>`)}</w:tr>`
      : `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cellXml(r.num ? [para(inline(r.num, { sz: SZ.body }), { jc: 'center', before: 40, after: 40 })] : [], `<w:tcW w:w="${NUM_W}" w:type="dxa"/>`)}${cellXml(r.paras, `<w:tcW w:w="${BODY_W}" w:type="dxa"/>`)}</w:tr>`)).join('');
    parts.push(`<w:tbl>${pr}${grid}${trs}</w:tbl>`, para('', { before: 0, after: 0 }));
    rows = [];
  };
  const last = () => rows[rows.length - 1];
  const attach = (xml) => {
    if (last() && !last().span) last().paras.push(xml);
    else rows.push({ num: '', paras: [xml] });
  };
  for (const b of parseBlocks(md)) {
    switch (b.type) {
      case 'break': flush(); parts.push(PAGE_BREAK); break;
      case 'heading':
        rows.push({ span: para(inline(b.text, { b: true }), { before: 60, after: 60, keepNext: true }), fill: b.level === 2 ? 'D9D9D9' : 'F2F2F2' });
        break;
      case 'item': {
        // "**1a** Tên tổ chức…" ⇒ số mục sang cột trái; ô tích, gạch đầu dòng ở lại cột phải theo cấp
        const m = /^\*\*([\w.]+)\*\*\s*(.*)$/.exec(b.text);
        const text = m ? m[2] : b.text;
        const marker = m || /^([☑☐]|[a-zđ]\))/.test(text) ? '' : '- ';
        const ind = Math.max(0, b.level - (m ? 0 : 1)) * 240;
        rows.push({ num: m ? m[1] : '', paras: [para(run(marker) + inline(text, { sz: SZ.table + 2 }), { ind, hanging: marker ? 200 : 0, before: 40, after: 40 })] });
        break;
      }
      case 'table': attach(table(b.rows, {})); break;
      case 'mermaid': attach(mermaidToTable(b.body.join('\n'), 0)); break;
      case 'code': b.body.forEach((l) => attach(para(run(l, { code: true, sz: SZ.small }), { before: 0, after: 0 }))); break;
      default: attach(para(inline(b.text, { sz: SZ.table + 2 }), { before: 20, after: 20 }));
    }
  }
  flush();
  return parts.join('');
}

/** Đầu mẫu: Mẫu 09 / 10 (không có quốc hiệu) ⇒ "Mẫu số …" + tiêu đề; mẫu thông báo ⇒ quốc hiệu, tiêu ngữ, kính gửi. */
function formHead(form, { toChuc = '' } = {}) {
  const out = [];
  const titleLines = form.tieuDeDong ?? [form.tieuDe];
  out.push(para(run(form.mau, { b: true }), { jc: 'right', after: 120 }));
  const d = form.dauVanBan;
  if (d) {
    const org = toChuc ? toChuc.toUpperCase() : d.benTrai[0];
    const rule = (n) => para(run('_'.repeat(n), { sz: SZ.small }), { jc: 'center', before: 0, after: 0 });
    const left1 = [para(run(org, { b: true, sz: SZ.nation }), { jc: 'center', before: 0, after: 0 }), rule(10)].map(wrap);
    const right1 = [para(run(d.quocHieu, { b: true, sz: SZ.nation }), { jc: 'center', before: 0, after: 0 }), para(run(d.tieuNgu, { b: true, sz: SZ.motto }), { jc: 'center', before: 0, after: 0 }), rule(24)].map(wrap);
    // "Số: …" đứng cùng hàng với dòng địa danh, ngày tháng như bản gốc
    const left2 = d.benTrai.slice(1).map((x) => wrap(para(run(x, { sz: SZ.body }), { jc: 'center', before: 120, after: 0 })));
    const right2 = [wrap(para(run(d.diaDanhNgay, { i: true }), { jc: 'center', before: 120, after: 0 }))];
    out.push(table([[left1, right1], [left2, right2]], { header: false, borders: false, widths: [3600, 5600] }));
  }
  titleLines.forEach((t, k) => out.push(para(run(t, { b: true, sz: SZ.title }), { jc: 'center', before: k ? 0 : 240, after: 0, keepNext: true })));
  if (d) out.push(para(run('________', { sz: SZ.small }), { jc: 'center', before: 0, after: 120 }));
  if (d?.kinhGui) out.push(para(run(d.kinhGui), { jc: 'center', before: 240 }));
  if (d?.loiMoDau) out.push(para(run(toChuc ? d.loiMoDau.replace(/…{3,}|\.{6,}|……+/, toChuc) : d.loiMoDau), { jc: 'both', before: 120 }));
  out.push(para('', { after: 0 }));
  return out.join('');
}

/** Khối ký: Nơi nhận bên trái, chức danh + (Ký, ghi rõ họ tên…) bên phải. Mẫu không có khối ký (09, 10) ⇒ không tự thêm. */
function signBlock(form) {
  const ky = (form.phan ?? []).find((p) => p.kieu === 'ky');
  if (!ky) return '';
  const { chucDanh, huongDan } = ky;
  const left = ky.noiNhan
    ? [para(run(ky.noiNhan.tieuDe, { b: true, i: true, sz: SZ.table }), { before: 0, after: 0 }), ...ky.noiNhan.dong.map((d) => para(run(d, { sz: SZ.small }), { before: 0, after: 0 }))].map(wrap)
    : [wrap(para(''))];
  const right = [para(run(chucDanh, { b: true }), { jc: 'center', before: 0, after: 0 }), para(run(huongDan, { i: true }), { jc: 'center', before: 0, after: 0 })].map(wrap);
  return para('', { after: 0 }) + table([[left, right]], { header: false, borders: false, widths: [4200, 5000] });
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:before="60" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="60"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:bCs/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

const HEADER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>2</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>`;

/** Dấu chấm điền thay cho ô trống khi xuất bản nộp (--final), như dòng "……" của mẫu gốc. */
const DOTS = '…………………………………………';

/**
 * Bản để nộp: ô [CẦN BỔ SUNG] thành dòng chấm; bỏ phần chữ do máy thêm (nguồn cột trong mã, đoạn "Theo mã nguồn (máy đọc…)",
 * ghi chú lỗi in của mẫu gốc). Ô tích ☑ do máy đánh giữ nguyên: đó là nội dung người ký phải kiểm, không phải ghi chú.
 */
export function finalizeMarkdown(md) {
  return md.split('\n')
    .filter((l) => !/^\s*\*Theo mã nguồn \(máy đọc/.test(l))
    .map((l) => l
      .replace(/\*\*\[CẦN BỔ SUNG\]\*\*|\[CẦN BỔ SUNG\]/g, DOTS)
      .replace(/ — \*từ mã nguồn:[^*]*\*/g, '')
      .replace(/ \*\(ô in lặp trong mẫu gốc\)\*/g, '')
      .replace(/ — theo cấu hình triển khai, cần xác nhận/g, '')
      .replace(/ — đối chiếu pháp nhân trên hóa đơn/g, ''))
    .join('\n');
}

/** Chú thích cuối mẫu (bản gốc để ở chân trang): mỗi nội dung một dòng, bỏ trùng. */
function footnoteBlock(form) {
  const seen = new Set();
  const lines = (form.chuThich ?? []).filter((c) => c.noiDung && !seen.has(c.noiDung) && seen.add(c.noiDung));
  if (!lines.length) return '';
  return para(run('Chú thích', { b: true, sz: SZ.small }), { before: 240, after: 0 }) + lines.map((c) => para(run((c.so ? c.so + '. ' : '') + c.noiDung, { sz: SZ.small }), { before: 0, after: 0 })).join('');
}

/**
 * @param {{ md: string, form?: object }[]} sections mỗi phần một mẫu; phần sau sang trang mới
 * @param {{ toChuc?: string, title?: string, ngay?: Date, moTa?: string, final?: boolean }} opts
 * @returns {Buffer}
 */
export function buildDocx(sections, { toChuc = '', title = '', ngay = new Date(), moTa = '', final = false } = {}) {
  const body = sections.map((s, k) => {
    const md = final ? finalizeMarkdown(s.md) : s.md;
    // Mẫu 09 / 10 gốc là bảng kẻ khung (cột số mục + cột nội dung); các mẫu thông báo là văn bản liền
    const khung = s.khung ?? /(?:^|\s)(?:09|10)$/.test(s.form?.mau ?? '');
    return [
      k ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '',
      s.form ? formHead(s.form, { toChuc }) : '',
      khung ? markdownFrame(md) : markdownBody(md),
      s.form ? footnoteBlock(s.form) : '',
      s.form ? signBlock(s.form) : '',
    ].join('');
  }).join('');
  // A4, lề trên / dưới 20 mm (1134), trái 30 mm (1701), phải 20 mm (1134); số trang đầu trang từ trang 2
  const sect = '<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr>';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}${sect}</w:body></w:document>`;
  const iso = ngay.toISOString().replace(/\.\d+Z$/, 'Z');
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:description>${xml(moTa)}</dc:description><dc:creator>${xml(toChuc || 'vi-pdpl')}</dc:creator><cp:lastModifiedBy>vi-pdpl</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`;
  const app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>vi-pdpl</Application></Properties>';
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>`;
  return zip([
    { name: '[Content_Types].xml', data: types },
    { name: '_rels/.rels', data: rels },
    { name: 'word/document.xml', data: doc },
    { name: 'word/styles.xml', data: STYLES },
    { name: 'word/header1.xml', data: HEADER },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'docProps/core.xml', data: core },
    { name: 'docProps/app.xml', data: app },
  ], ngay);
}
