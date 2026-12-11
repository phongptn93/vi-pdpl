// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Tên lệnh, cờ, giá trị của CLI — NGUỒN DUY NHẤT.
//
// Quy ước: tên CHUẨN là tiếng Anh (theo thói quen CLI, khớp thuật ngữ quốc tế: DPIA, controller, processor);
// tên tiếng Việt không dấu là BÍ DANH, vẫn chạy để không làm hỏng script / baseline đã có.
// Chữ in ra (kết quả, trợ giúp, hồ sơ) vẫn là tiếng Việt.
// Giá trị nội bộ (snapshot, khai-bao.json, JSON đầu ra) giữ nguyên tiếng Việt: đổi sẽ làm hỏng baseline đã commit.

/** Lệnh chuẩn → bí danh tiếng Việt. */
export const COMMANDS = {
  audit: ['tong-hop'],
  inventory: ['danh-muc'],
  collect: ['thu-thap'],
  flows: ['luong'],
  'ai-trace': ['goi-ai'],
  retention: ['luu-tru'],
  declare: ['khai-bao'],
  dpia: ['ho-so'],
  'check-doc': ['kiem-ho-so'],
  incident: ['su-co'],
  snapshot: ['chup'],
  diff: ['so-sanh'],
  scan: ['quet'],
  law: ['luat'],
  explain: ['giai-thich'],
};

/** Cờ chuẩn → bí danh tiếng Việt. */
export const FLAGS = {
  format: [], out: [], baseline: [], current: [], snapshot: [], ignore: [], 'fail-on': [],
  internal: ['noi-bo'],
  frontend: ['giao-dien'],
  declaration: ['khai-bao'],
  type: ['loai'],
  layout: ['dang'],
  'cover-letter': ['thong-bao-nop'],
  org: ['to-chuc'],
  depth: ['sau'],
  source: ['nguon'],
  search: ['tim'],
  role: ['vai-tro'],
  'detected-at': ['phat-hien'],
  now: ['bay-gio'],
  data: ['loai-du-lieu'],
  act: ['hanh-vi'],
  affected: ['du-lieu'],
  where: ['dia-diem'],
  impact: ['hau-qua'],
  measures: ['bien-phap'],
  status: ['tinh-trang'],
  sources: ['van-ban'],
  'fail-stale': [],
  final: ['ban-nop'],
};

/** Cờ không nhận giá trị. */
export const BOOLEAN_FLAGS = new Set(['cover-letter', 'status', 'sources', 'fail-stale', 'final']);

/** Giá trị tiếng Anh → giá trị nội bộ (tiếng Việt). Giá trị tiếng Việt cũ vẫn được nhận nguyên. */
export const VALUES = {
  type: { processing: 'xu-ly', transfer: 'xuyen-bien-gioi' },
  layout: { form: 'mau', articles: 'noi-dung' },
  role: { controller: 'kiem-soat', joint: 'kiem-soat-va-xu-ly', processor: 'xu-ly', 'third-party': 'ben-thu-ba' },
  data: { location: 'vi-tri', biometric: 'sinh-trac', financial: 'tai-chinh' },
  'fail-on': { update: 'can-cap-nhat', review: 'can-xem' },
};

const commandAlias = new Map(Object.entries(COMMANDS).flatMap(([k, vs]) => [[k, k], ...vs.map((v) => [v, k])]));
const flagAlias = new Map(Object.entries(FLAGS).flatMap(([k, vs]) => [[k, k], ...vs.map((v) => [v, k])]));

export const canonicalCommand = (name) => commandAlias.get(name) ?? null;

function mapValue(flag, value) {
  const table = VALUES[flag];
  if (!table || value === undefined) return value;
  return value.split(',').map((v) => table[v.trim()] ?? v.trim()).join(',');
}

/**
 * Chuẩn hoá argv: lệnh và cờ về tên chuẩn, giá trị về giá trị nội bộ. Hỗ trợ `--co gia-tri` và `--co=gia-tri`.
 * Cờ lạ giữ nguyên để lệnh tự báo.
 */
export function normalizeArgs(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (i === 0 && !a.startsWith('--')) { out.push(canonicalCommand(a) ?? a); continue; }
    if (!a.startsWith('--')) { out.push(a); continue; }
    const [rawName, inline] = a.slice(2).split(/=(.*)/s);
    const name = flagAlias.get(rawName) ?? rawName;
    out.push(`--${name}`);
    if (BOOLEAN_FLAGS.has(name)) continue;
    const value = inline !== undefined ? inline : argv[++i];
    if (value !== undefined) out.push(mapValue(name, value));
  }
  return out;
}
