#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Dựng docs/demo.svg — ảnh cửa sổ terminal cho README — từ kết quả CHẠY THẬT trên examples/.
// Đổi CLI ⇒ chạy lại `npm run demo` để ảnh không lệch với công cụ.
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCENES = [
  ['diff', 'examples/saas-mau', '--baseline', 'examples/baseline-goc.json', '--fail-on', 'update'],
  ['ai-trace', 'examples/saas-mau'],
];

const PALETTE = { 31: '#ff7b72', 32: '#3fb950', 33: '#d29922', 34: '#79c0ff', 36: '#79c0ff', 90: '#8b949e' };
const FG = '#e6edf3';
const FONT = 14;
const CHAR = FONT * 0.6; // độ rộng ước tính một ký tự đơn cách
const LINE = 21;
const PAD_X = 22;
const TOP = 54;

function run(argv) {
  try {
    return execFileSync(process.execPath, [join(ROOT, 'bin', 'vi-pdpl.js'), ...argv, '--format', 'text'], {
      cwd: ROOT, encoding: 'utf8', env: Object.fromEntries(Object.entries({ ...process.env, FORCE_COLOR: '1' }).filter(([k]) => k !== 'NO_COLOR')),
    });
  } catch (e) {
    return e.stdout; // diff --fail-on thoát mã 1 — vẫn lấy kết quả
  }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Một dòng có mã màu ANSI ⇒ các đoạn {text, color, bold}. */
function segments(line) {
  const out = [];
  let state = { color: FG, bold: false };
  let last = 0;
  for (const m of line.matchAll(/\x1b\[([0-9;]*)m/g)) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), ...state });
    const codes = m[1].split(';').filter(Boolean).map(Number);
    if (!codes.length || codes.includes(0)) state = { color: FG, bold: false };
    for (const code of codes) {
      if (code === 1) state = { ...state, bold: true };
      else if (code === 2) state = { ...state, color: PALETTE[90] };
      else if (PALETTE[code]) state = { ...state, color: PALETTE[code] };
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), ...state });
  return out;
}

const lines = [];
SCENES.forEach((argv, i) => {
  if (i) lines.push('');
  lines.push(`\x1b[32m$\x1b[0m \x1b[1mvi-pdpl ${argv.join(' ')}\x1b[0m`);
  lines.push(...run(argv).replace(/\s+$/, '').split('\n'));
});

const plain = (l) => l.replace(/\x1b\[[0-9;]*m/g, '');
const cols = Math.max(...lines.map((l) => plain(l).length));
const W = Math.ceil(PAD_X * 2 + cols * CHAR);
const H = TOP + lines.length * LINE + 20;

const body = lines.map((l, i) => {
  const y = TOP + i * LINE;
  const spans = segments(l).map((s) => `<tspan fill="${s.color}"${s.bold ? ' font-weight="700"' : ''}>${esc(s.text)}</tspan>`).join('');
  return `  <text x="${PAD_X}" y="${y}" xml:space="preserve">${spans}</text>`;
}).join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="vi-pdpl diff và ai-trace chạy trên dự án mẫu">
  <title>vi-pdpl diff và ai-trace chạy trên dự án mẫu</title>
  <rect width="${W}" height="${H}" rx="10" fill="#0d1117"/>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="none" stroke="#30363d"/>
  <circle cx="20" cy="18" r="6" fill="#ff5f57"/><circle cx="40" cy="18" r="6" fill="#febc2e"/><circle cx="60" cy="18" r="6" fill="#28c840"/>
  <text x="${W / 2}" y="22" fill="#8b949e" font-size="12" text-anchor="middle" font-family="ui-sans-serif, -apple-system, 'Segoe UI', sans-serif">vi-pdpl — examples/saas-mau</text>
  <g font-family="ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, 'DejaVu Sans Mono', Menlo, monospace" font-size="${FONT}">
${body}
  </g>
</svg>
`;

mkdirSync(join(ROOT, 'docs'), { recursive: true });
writeFileSync(join(ROOT, 'docs', 'demo.svg'), svg);
console.log(`docs/demo.svg: ${lines.length} dòng, ${W}×${H}px`);
