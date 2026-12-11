import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAW, SOURCES, freshness } from '../src/law/index.js';

const soCua = (vanBan) => /(\d+\/\d{4}\/(?:QH\d+|NĐ-CP))/.exec(vanBan.replace(/\s*\(sửa đổi bởi.*\)$/, ''))?.[1];

test('danh mục văn bản khớp kho: văn bản có trong kho phải có trong danh mục và ngược lại', () => {
  const inKho = new Set(Object.values(LAW).map((l) => soCua(l.vanBan)).filter(Boolean));
  const listed = new Map(SOURCES.vanBan.map((v) => [v.so, v]));
  for (const so of inKho) {
    assert.ok(listed.has(so), `kho có ${so} nhưng danh mục van-ban.json thiếu`);
    assert.notEqual(listed.get(so).trongKho, 'khong', `${so} có trong kho mà danh mục ghi "không có"`);
  }
  for (const v of SOURCES.vanBan.filter((x) => x.trongKho !== 'khong')) assert.ok(inKho.has(v.so), `danh mục ghi ${v.so} có trong kho nhưng kho không có`);
});

test('danh mục: ngày hợp lệ, văn bản hết hiệu lực có ngày hết hiệu lực, lần tra có truy vấn', () => {
  const D = /^\d{4}-\d{2}-\d{2}$/;
  for (const v of SOURCES.vanBan) {
    assert.match(v.banHanh, D, v.so);
    assert.match(v.hieuLuc, D, v.so);
    if (v.trangThai === 'het-hieu-luc') assert.match(v.hetHieuLuc ?? '', D, `${v.so} thiếu hetHieuLuc`);
  }
  assert.match(SOURCES.traVanBanMoi.ngay, D);
  assert.ok(SOURCES.traVanBanMoi.truyVan.length >= 2);
});

test('freshness: quá hạn tra lại ⇒ overdue', () => {
  const last = new Date(SOURCES.traVanBanMoi.ngay);
  const ok = new Date(last.getTime() + (SOURCES.hanTraLai - 1) * 86_400_000);
  const late = new Date(last.getTime() + (SOURCES.hanTraLai + 1) * 86_400_000);
  assert.equal(freshness(ok).overdue, false);
  assert.equal(freshness(late).overdue, true);
});

test('freshness: danh sách phụ (mã số thuế nhà cung cấp nước ngoài) có hạn riêng, quá hạn làm cả kho quá hạn', () => {
  const d = SOURCES.danhSachPhu[0];
  const last = new Date(d.kiemNgay);
  const sooner = new Date(last.getTime() + (d.hanNgay - 1) * 86_400_000);
  const later = new Date(last.getTime() + (d.hanNgay + 1) * 86_400_000);
  assert.equal(freshness(sooner).phu[0].overdue, false);
  const f = freshness(later);
  assert.equal(f.phu[0].overdue, true);
  assert.equal(f.overdue, true, 'danh sách phụ quá hạn ⇒ law --status --fail-stale phải thất bại');
});

test('danh sách phụ: có nguồn, ngày hợp lệ, hạn dương', () => {
  for (const d of SOURCES.danhSachPhu) {
    assert.match(d.kiemNgay, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(d.hanNgay > 0 && d.nguon && d.dungO, d.id);
  }
});
