// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Kiểu in cho terminal: gọn trong 80 cột, có màu, không bảng Markdown, không emoji (emoji làm lệch cột).
// Màu: tắt khi NO_COLOR; bật ép khi FORCE_COLOR; mặc định theo stdout có phải terminal không.
import { LAW, resolve } from './law/index.js';

const useColor = () => !process.env.NO_COLOR && (!!process.env.FORCE_COLOR || !!process.stdout.isTTY);
const sgr = (code) => (s) => (useColor() ? `\x1b[${code}m${s}\x1b[0m` : String(s));

export const c = {
  bold: sgr('1'), dim: sgr('2'), red: sgr('31'), green: sgr('32'), yellow: sgr('33'),
  blue: sgr('34'), cyan: sgr('36'), gray: sgr('90'), redBold: sgr('1;31'), greenBold: sgr('1;32'), yellowBold: sgr('1;33'),
};

/** Tô màu TỪNG DÒNG (giữ màu khi văn bản đã ngắt dòng, và khi bị cắt theo dòng như less / ảnh demo). */
export const paint = (fn, text) => String(text).split('\n').map((l) => (l.trim() ? l.replace(/^(\s*)(.*)$/, (_, sp, rest) => sp + fn(rest)) : l)).join('\n');

/**
 * Ký hiệu mức: chỉ dùng ký tự có trong mọi phông đơn cách (×, !, ·). ✖ / ▲ / ✔ thường phải lấy từ
 * phông khác ⇒ rộng hơn một ô, làm lệch cột.
 */
export const SYM = { error: '×', warn: '!', info: '·', ok: '✓' };

/** Độ dài hiển thị (bỏ mã màu). */
export const width = (s) => String(s).replace(/\x1b\[[0-9;]*m/g, '').length;
export const pad = (s, n) => s + ' '.repeat(Math.max(0, n - width(s)));

/** Ngắt dòng theo từ, thụt `indent` từ dòng thứ hai. */
export function wrap(text, max = 78, indent = 0) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (line && width(line) + 1 + width(w) > max - (lines.length ? indent : 0)) { lines.push(line); line = w; }
    else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  return lines.map((l, i) => (i ? ' '.repeat(indent) + l : l)).join('\n');
}

const SHORT_VB = [[/^Luật 91\/2025\/QH15$/, 'Luật 91'], [/^Nghị định (\d+)\/\d+\/NĐ-CP$/, 'NĐ $1']];

/** Trích dẫn rút gọn cho terminal: "Luật 91/2025/QH15, Điều 20, khoản 1" ⇒ "Luật 91 Đ20 k1". */
export function citeShort(key) {
  if (!LAW[key]) return key;
  const r = resolve(key);
  const l = r.entry;
  // "Nghị định 356/2025/NĐ-CP (sửa đổi bởi Nghị định 392/2026/NĐ-CP)" ⇒ "NĐ 356 … (sđ NĐ 392)"
  const amendedBy = /\(sửa đổi bởi Nghị định (\d+)\/\d+\/NĐ-CP\)/.exec(l.vanBan)?.[1];
  let vb = l.vanBan.replace(/\s*\(sửa đổi bởi.*\)$/, '');
  for (const [re, to] of SHORT_VB) vb = vb.replace(re, to);
  const note = amendedBy ? ` (sđ NĐ ${amendedBy})` : r.partial.length ? ' (đã sửa một phần)' : r.repealed ? ' (đã bãi bỏ)' : '';
  const d = l.dieu.replace(/Điều\s+(\d+)/g, 'Đ$1').replace(/khoản\s+/g, 'k').replace(/,\s*/g, ' ').replace(/\s+k(\d+)\s+k(\d+)/, ' k$1–$2');
  return `${vb} ${d}`.trim() + note;
}

/** Gộp các trích dẫn cùng văn bản: ["NĐ 356 Đ20", "NĐ 356 Đ18"] ⇒ "NĐ 356 Đ20, Đ18". */
export function citeList(keys) {
  const byVb = new Map();
  for (const k of keys) {
    const s = citeShort(k);
    const m = /^(Luật \d+|NĐ \d+)\s+(.*)$/.exec(s);
    const vb = m ? m[1] : s;
    if (!byVb.has(vb)) byVb.set(vb, []);
    if (m && !byVb.get(vb).includes(m[2])) byVb.get(vb).push(m[2]);
  }
  return [...byVb].map(([vb, ds]) => (ds.length ? `${vb} ${ds.join(', ')}` : vb)).join(' · ');
}

/** Chọn kiểu in: --format text | md | json; mặc định text khi chạy trực tiếp trên terminal, md khi bị chuyển hướng. */
export function outputMode(flagValue) {
  if (flagValue) return flagValue;
  return process.stdout.isTTY || process.env.FORCE_COLOR ? 'text' : 'md';
}
