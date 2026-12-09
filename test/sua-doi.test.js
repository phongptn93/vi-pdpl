import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { LAW, AMENDMENTS, resolveIn, resolve, cite } from '../src/law/index.js';
import { citeShort } from '../src/term.js';

const fake = {
  'A.k4': { key: 'A.k4', vanBan: 'Nghị định 1/2025/NĐ-CP', dieu: 'Điều 19, khoản 4', nguyenVan: 'cũ' },
  'A.k4@2': { key: 'A.k4@2', vanBan: 'Nghị định 1/2025/NĐ-CP (sửa đổi bởi Nghị định 2/2026/NĐ-CP)', dieu: 'Điều 19, khoản 4', nguyenVan: 'mới' },
  'A.k5': { key: 'A.k5', vanBan: 'Nghị định 1/2025/NĐ-CP', dieu: 'Điều 19, khoản 5', nguyenVan: '15 ngày' },
  'A.k6': { key: 'A.k6', vanBan: 'Nghị định 1/2025/NĐ-CP', dieu: 'Điều 19, khoản 6', nguyenVan: 'x' },
};
const ams = [
  { cu: 'A.k4', moi: 'A.k4@2', loai: 'sua-doi', hieuLucTu: '2026-11-15', canCu: 'B.d44' },
  { cu: 'A.k5', moi: null, loai: 'thay-cum-tu', hieuLucTu: '2026-11-15', canCu: 'B.d44', ghiChu: 'thay "15 ngày" bằng "11 ngày làm việc"' },
  { cu: 'A.k6', moi: null, loai: 'bai-bo', hieuLucTu: '2026-11-15', canCu: 'B.d44' },
];

test('resolveIn: trước ngày hiệu lực dùng bản cũ, từ ngày hiệu lực dùng bản mới', () => {
  assert.equal(resolveIn(fake, ams, 'A.k4', new Date('2026-11-14')).key, 'A.k4');
  const r = resolveIn(fake, ams, 'A.k4', new Date('2026-11-15'));
  assert.equal(r.key, 'A.k4@2');
  assert.equal(r.superseded, true);
  assert.equal(r.entry.nguyenVan, 'mới');
});

test('resolveIn: thay cụm từ ⇒ giữ mục, đánh dấu sửa một phần; bãi bỏ ⇒ repealed', () => {
  const p = resolveIn(fake, ams, 'A.k5', new Date('2026-12-01'));
  assert.equal(p.key, 'A.k5');
  assert.equal(p.partial.length, 1);
  assert.equal(resolveIn(fake, ams, 'A.k6', new Date('2026-12-01')).repealed, true);
  assert.equal(resolveIn(fake, ams, 'A.k6', new Date('2026-01-01')).repealed, false);
});

test('kho thật: bảng sửa đổi trỏ tới mục / mẫu có thật, có căn cứ và ngày hiệu lực', () => {
  const mauDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'law', 'mau');
  const mau = new Set(readdirSync(mauDir));
  const LOAI = new Set(['sua-doi', 'bo-sung', 'bai-bo', 'thay-cum-tu', 'thay-the']);
  for (const a of AMENDMENTS) {
    assert.ok(LOAI.has(a.loai), `loại lạ: ${a.loai}`);
    assert.match(a.hieuLucTu ?? '', /^\d{4}-\d{2}-\d{2}$/, `thiếu hieuLucTu: ${JSON.stringify(a)}`);
    assert.ok(LAW[a.canCu], `căn cứ không có trong kho: ${a.canCu}`);
    for (const k of [a.cu, a.moi].filter(Boolean)) {
      const m = /^mau(\d*):(.+)$/.exec(k);
      if (m) assert.ok(mau.has(`ND${m[1] || '356'}-mau-${m[2]}.json`), `mẫu không có: ${k}`);
      else assert.ok(LAW[k], `mục không có trong kho: ${k}`);
    }
    if (a.loai === 'sua-doi' && a.moi) assert.match(LAW[a.moi].vanBan, /sửa đổi bởi/, `${a.moi} phải ghi rõ văn bản sửa đổi`);
    if (a.loai === 'thay-cum-tu') assert.ok(a.ghiChu, `${a.cu}: thay cụm từ phải kèm nguyên văn câu sửa`);
  }
});

test('trích dẫn mục đã bị sửa ⇒ ra bản đang hiệu lực, có ghi chú sửa đổi', () => {
  for (const a of AMENDMENTS.filter((x) => x.loai === 'sua-doi' && x.moi && x.cu && !/^mau/.test(x.cu) && x.cuDieu === LAW[x.cu].dieu)) {
    if (a.hieuLucTu > new Date().toISOString().slice(0, 10)) continue;
    assert.equal(resolve(a.cu).key !== a.cu, true, a.cu);
    assert.match(cite(a.cu), /sửa đổi bởi/);
    assert.match(citeShort(a.cu), /\(sđ NĐ \d+\)/);
  }
});

test('mục gộp nhiều khoản chỉ bị sửa một khoản ⇒ sửa một phần, KHÔNG thay hẳn (giữ các khoản còn hiệu lực)', () => {
  const law = { ...fake, 'D19': { key: 'D19', vanBan: 'Nghị định 1/2025/NĐ-CP', dieu: 'Điều 19', nguyenVan: '1. …\n4. cũ\n5. …' } };
  const a = [{ cu: 'D19', cuDieu: 'Điều 19, khoản 4', moi: 'A.k4@2', loai: 'sua-doi', hieuLucTu: '2026-11-15', canCu: 'B.d44' }];
  const r = resolveIn(law, a, 'D19', new Date('2026-12-01'));
  assert.equal(r.key, 'D19');
  assert.equal(r.superseded, false);
  assert.equal(r.partial[0].moi, 'A.k4@2');
});

test('kho thật: Điều 19 NĐ 356 (gộp khoản) giữ nguyên + ghi sửa một phần; Điều 26 bị thay trọn', () => {
  const d19 = resolve('ND356.dgtd-xu-ly.ho-so', new Date('2026-12-09'));
  assert.equal(d19.superseded, false);
  assert.ok(d19.partial.length >= 3);
  assert.match(cite('ND356.dgtd-xu-ly.ho-so', new Date('2026-12-09')), /sửa một phần bởi Nghị định 392/);
  assert.equal(resolve('ND356.dgtd-xu-ly.ho-so', new Date('2026-11-01')).partial.length, 0, 'trước 15/11 chưa sửa');
  const d26 = resolve('ND356.dieu-26', new Date('2026-12-09'));
  assert.equal(d26.superseded, true);
  assert.match(d26.entry.vanBan, /sửa đổi bởi Nghị định 392/);
});
