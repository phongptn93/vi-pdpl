import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { normalizeArgs, COMMANDS, FLAGS, VALUES, canonicalCommand } from '../src/cli-names.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (...a) => execFileSync(process.execPath, [join(ROOT, 'bin', 'vi-pdpl.js'), ...a], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

test('tên chuẩn: lệnh và cờ đều là tiếng Anh ASCII, bí danh không trùng nhau', () => {
  const all = [];
  for (const [k, vs] of Object.entries(COMMANDS)) { assert.match(k, /^[a-z][a-z-]*$/); all.push(k, ...vs); }
  assert.equal(new Set(all).size, all.length, 'bí danh lệnh bị trùng');
  const flags = [];
  for (const [k, vs] of Object.entries(FLAGS)) { assert.match(k, /^[a-z][a-z-]*$/); flags.push(k, ...vs); }
  assert.equal(new Set(flags).size, flags.length, 'bí danh cờ bị trùng');
});

test('bí danh tiếng Việt về tên chuẩn', () => {
  assert.equal(canonicalCommand('ho-so'), 'dpia');
  assert.equal(canonicalCommand('su-co'), 'incident');
  assert.equal(canonicalCommand('dpia'), 'dpia');
  assert.equal(canonicalCommand('khong-co'), null);
  assert.deepEqual(normalizeArgs(['ho-so', '.', '--loai', 'xuyen-bien-gioi', '--thong-bao-nop']), ['dpia', '.', '--type', 'xuyen-bien-gioi', '--cover-letter']);
});

test('giá trị tiếng Anh về giá trị nội bộ; danh sách phẩy; dạng --co=gia-tri', () => {
  assert.deepEqual(normalizeArgs(['incident', '--role', 'processor', '--data=location,biometric']), ['incident', '--role', 'xu-ly', '--data', 'vi-tri,sinh-trac']);
  assert.deepEqual(normalizeArgs(['diff', '.', '--fail-on', 'update']), ['diff', '.', '--fail-on', 'can-cap-nhat']);
  assert.deepEqual(normalizeArgs(['dpia', '--type', 'processing', '--layout', 'articles']), ['dpia', '--type', 'xu-ly', '--layout', 'noi-dung']);
  for (const table of Object.values(VALUES)) for (const v of Object.keys(table)) assert.match(v, /^[a-z][a-z-]*$/);
});

test('mọi lệnh chuẩn có trong CLI và trong README', () => {
  const bin = readFileSync(join(ROOT, 'bin', 'vi-pdpl.js'), 'utf8');
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  for (const k of Object.keys(COMMANDS)) {
    assert.ok(new RegExp(`['\\s]${k}'?:\\s*cmd`).test(bin) || bin.includes(`'${k}': cmd`), `CLI thiếu lệnh ${k}`);
    assert.ok(readme.includes(`\`${k}`), `README thiếu lệnh ${k}`);
  }
});

test('tên cũ và tên mới cho cùng kết quả', () => {
  assert.equal(
    run('so-sanh', 'examples/saas-mau', '--baseline', 'examples/baseline-goc.json', '--format', 'md'),
    run('diff', 'examples/saas-mau', '--baseline', 'examples/baseline-goc.json', '--format', 'md'),
  );
  const vi = run('su-co', '--vai-tro', 'xu-ly', '--phat-hien', '08/12/2026 09:30', '--bay-gio', '09/12/2026 08:00');
  const en = run('incident', '--role', 'processor', '--detected-at', '08/12/2026 09:30', '--now', '09/12/2026 08:00');
  assert.equal(vi, en);
  assert.match(en, /Bên xử lý/);
});
