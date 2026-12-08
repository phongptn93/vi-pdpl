// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
import { DETECTORS } from './detectors.js';

const LABELED = new Set(['PD02', 'PD05', 'PD06']);
const compiled =DETECTORS.map((d) => ({ ...d, rx: new RegExp(d.re, 'giu') }));

/** Che giá trị: giữ 2 ký tự đầu và 2 ký tự cuối. Không bao giờ in nguyên giá trị tìm được. */
export function mask(value) {
  const s = String(value);
  if (s.length <= 4) return '•'.repeat(s.length);
  return s.slice(0, 2) + '•'.repeat(Math.min(s.length - 4, 10)) + s.slice(-2);
}

function lineCol(text, index) {
  const before = text.slice(0, index);
  const line = before.split('\n').length;
  return { line, col: index - before.lastIndexOf('\n') };
}

/**
 * Quét một chuỗi văn bản.
 * @param {string} text
 * @param {{ignore?: string[]}} [opts] ignore: giá trị (nguyên văn) hoặc mã quy tắc cần bỏ qua
 */
export function scanText(text, opts = {}) {
  const ignore = new Set(opts.ignore ?? []);
  const findings = [];
  for (const d of compiled) {
    if (ignore.has(d.id)) continue;
    d.rx.lastIndex = 0;
    for (const m of text.matchAll(d.rx)) {
      const value = m[d.valueGroup ?? 0] ?? m[0];
      const plain = value.replace(/[ .-]/g, '');
      if (ignore.has(value) || ignore.has(plain)) continue;
      if (d.validate && !d.validate(d.id === 'PD04' ? value : plain)) continue;
      const offset = m.index + m[0].indexOf(value);
      const { line, col } = lineCol(text, offset);
      const shown = d.group === 'ro-ri' || d.group === 'nhay-cam' ? value : mask(plain);
      findings.push({ id: d.id, group: d.group, label: d.label, level: d.level, line, col, offset, value: shown, fix: d.fix, canCu: d.canCu });
    }
  }
  // Phát hiện có nhãn (CMND, STK, MST) thắng phát hiện không nhãn cùng vị trí: MST 0312345678 trùng dạng số di động.
  const labeled = new Set(findings.filter((f) => LABELED.has(f.id)).map((f) => f.offset));
  return findings
    .filter((f) => LABELED.has(f.id) || !labeled.has(f.offset))
    .map(({ offset, ...f }) => f)
    .sort((a, b) => a.line - b.line || a.col - b.col);
}
