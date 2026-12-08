// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
import { statSync, lstatSync, readdirSync, readFileSync } from 'node:fs';

/** Tệp không đọc được trong lần quét gần nhất (đang bị khoá, tệp đám mây chưa tải về…). */
export const unreadable = [];

/** Đọc tệp; lỗi thì ghi vào `unreadable` và trả null — một tệp hỏng không được làm sập cả lần quét. */
export function readSafe(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (e) {
    unreadable.push({ file, code: e.code ?? 'ERR' });
    return null;
  }
}
import { join, extname, basename } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', 'bin', 'obj', 'dist', '.angular', 'coverage', 'Migrations', 'migrations', 'UnitTests', 'test', 'tests', '__tests__', 'e2e', 'venv', '__pycache__', 'site-packages', 'target', 'build', 'out', 'vendor']);
const SKIP_FILE = /(\.Designer\.cs|ModelSnapshot\.cs|\.spec\.ts|\.test\.[jt]s|\.min\.js)$/i;

/**
 * Duyệt tệp theo đuôi, bỏ thư mục build / test / migration.
 * @param {string} root
 * @param {Set<string>} exts đuôi chữ thường, có dấu chấm
 */
export function* walk(root, exts) {
  const st = statSync(root);
  if (st.isFile()) { yield root; return; }
  for (const name of readdirSync(root)) {
    // _wt-*: git worktree đặt trong repo (bản sao đầy đủ) — quét vào là trùng lặp và rất chậm.
    if (SKIP_DIRS.has(name) || name.startsWith('.') || name.startsWith('_wt')) continue;
    const full = join(root, name);
    let s;
    try { s = lstatSync(full); } catch { continue; }
    if (s.isSymbolicLink()) continue; // junction / symlink: tránh vòng lặp và quét trùng
    if (s.isDirectory()) yield* walk(full, exts);
    else if (exts.has(extname(name).toLowerCase()) && !SKIP_FILE.test(basename(name)) && s.size < 2_000_000) yield full;
  }
}
