// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Kho điều khoản — NGUỒN DUY NHẤT cho mọi trích dẫn pháp lý của plugin.
//
// Mỗi tệp JSON trong thư mục này là một văn bản; mỗi mục:
//   { key, vanBan, dieu, tieuDe, nguyenVan, nguon, doiChieu }
// `nguyenVan` chép đúng từng chữ từ nguồn chính thức (Công báo, vanban.chinhphu.vn).
// Không thêm mục theo trí nhớ: thiếu `nguon` hoặc `doiChieu` thì test báo lỗi.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const STALE_DAYS = 90;

/** @type {Record<string,{key:string,vanBan:string,dieu:string,tieuDe:string,nguyenVan:string,nguon:string,doiChieu:string}>} */
export const LAW = {};
for (const f of readdirSync(DIR).filter((n) => n.endsWith('.json')).sort()) {
  for (const item of JSON.parse(readFileSync(join(DIR, f), 'utf8'))) LAW[item.key] = item;
}

/** Trích ngắn để in kèm phát hiện: "Luật 91/2025/QH15, Điều 20, khoản 1". */
export function cite(key) {
  const l = LAW[key];
  return l ? `${l.vanBan}, ${l.dieu}` : `(chưa có trong kho: ${key})`;
}

export function lawStatus(today = new Date()) {
  const items = Object.values(LAW);
  const dates = items.map((l) => l.doiChieu).filter(Boolean).sort();
  const oldest = dates[0] ?? null;
  const ageDays = oldest ? Math.floor((today - new Date(oldest)) / 86_400_000) : null;
  return {
    total: items.length,
    vanBan: [...new Set(items.map((l) => l.vanBan))],
    // Chép tay từ ảnh scan (NĐ 330) chưa có lần soát thứ hai ⇒ chưa tính là đã đối chiếu.
    unverified: items.filter((l) => !l.nguyenVan || !l.nguon || !l.doiChieu || /^chep-tay/.test(l.kiemTra ?? '')).length,
    oldest,
    stale: ageDays !== null && ageDays > STALE_DAYS,
  };
}

/** Tìm theo từ khoá trong tiêu đề / nguyên văn. */
export function searchLaw(q) {
  const s = q.toLowerCase();
  return Object.values(LAW).filter((l) => `${l.tieuDe} ${l.nguyenVan}`.toLowerCase().includes(s));
}
