// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Kho điều khoản — NGUỒN DUY NHẤT cho mọi trích dẫn pháp lý của plugin.
//
// Mỗi tệp JSON trong thư mục này là một văn bản; mỗi mục:
//   { key, vanBan, dieu, tieuDe, nguyenVan, nguon, doiChieu, kiemTra, [hieuLucTu, suaDoiTai] }
// `nguyenVan` chép đúng từng chữ từ nguồn chính thức (Công báo, vanban.chinhphu.vn).
// Không thêm mục theo trí nhớ: thiếu `nguon` hoặc `doiChieu` thì test báo lỗi.
//
// `sua-doi.json` (không phải mục luật) ánh xạ văn bản sửa đổi: { cu, moi, loai, hieuLucTu, canCu, ghiChu }.
//   loai: sua-doi | thay-the ⇒ trích `cu` từ ngày hieuLucTu sẽ chuyển sang `moi`
//         bai-bo           ⇒ `cu` hết hiệu lực
//         thay-cum-tu      ⇒ `cu` còn hiệu lực nhưng có chữ đã đổi (ghiChu) — cảnh báo khi trích
//         bo-sung          ⇒ `moi` là nội dung thêm, không thay mục nào
// Kho không tự "hợp nhất" văn bản: nội dung mới phải là nguyên văn văn bản sửa đổi ghi lại.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const STALE_DAYS = 90;
const MAP_FILE = 'sua-doi.json';

/** @type {Record<string,{key:string,vanBan:string,dieu:string,tieuDe:string,nguyenVan:string,nguon:string,doiChieu:string,kiemTra?:string,hieuLucTu?:string,suaDoiTai?:string}>} */
export const LAW = {};
const SOURCES_FILE = 'van-ban.json';
for (const f of readdirSync(DIR).filter((n) => n.endsWith('.json') && n !== MAP_FILE && n !== SOURCES_FILE).sort()) {
  for (const item of JSON.parse(readFileSync(join(DIR, f), 'utf8'))) LAW[item.key] = item;
}

/** Danh mục văn bản kho biết tới + lần tra văn bản mới gần nhất (src/law/van-ban.json). */
export const SOURCES = existsSync(join(DIR, SOURCES_FILE)) ? JSON.parse(readFileSync(join(DIR, SOURCES_FILE), 'utf8')) : { vanBan: [], traVanBanMoi: null, hanTraLai: 30 };

/**
 * Kho không tự biết văn bản mới ban hành. Trả về số ngày từ lần tra gần nhất và có quá hạn tra lại không.
 * Quá hạn ⇒ skill phải tra web trước khi soạn hồ sơ; CI định kỳ mở issue nhắc.
 */
export function freshness(today = new Date()) {
  const last = SOURCES.traVanBanMoi?.ngay ?? null;
  const days = last ? Math.floor((today - new Date(last)) / 86_400_000) : null;
  const limit = SOURCES.hanTraLai ?? 30;
  // Danh sách phụ (không phải văn bản luật nhưng điền thẳng vào hồ sơ, vd mã số thuế nhà cung cấp nước ngoài): mỗi danh sách có hạn riêng.
  const phu = (SOURCES.danhSachPhu ?? []).map((d) => {
    const ngay = Math.floor((today - new Date(d.kiemNgay)) / 86_400_000);
    return { id: d.id, ten: d.ten, kiemNgay: d.kiemNgay, days: ngay, limit: d.hanNgay, overdue: ngay > d.hanNgay };
  });
  return { lastSearch: last, days, limit, overdue: days === null || days > limit || phu.some((d) => d.overdue), phu };
}

/** Bảng sửa đổi (rỗng nếu chưa có văn bản sửa đổi nào). */
export const AMENDMENTS = existsSync(join(DIR, MAP_FILE)) ? JSON.parse(readFileSync(join(DIR, MAP_FILE), 'utf8')) : [];

const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d);
const inForce = (a, ngay) => !a.hieuLucTu || a.hieuLucTu <= iso(ngay);

/** Các sửa đổi đã có hiệu lực tại `ngay` đụng tới mục `key`. */
export function amendmentsOf(key, ngay = new Date(), amendments = AMENDMENTS) {
  return amendments.filter((a) => a.cu === key && inForce(a, ngay));
}

const normDieu = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim();

/** Sửa đổi `a` có phủ trọn mục `entry` không: không ghi cuDieu ⇒ coi là trọn; có ⇒ phải trùng điều / khoản của mục. */
function isWhole(entry, a) {
  if (!entry) return false;
  if (!a.cuDieu) return true;
  return normDieu(entry.dieu) === normDieu(a.cuDieu) || normDieu(a.cuDieu) === normDieu(entry.dieu.replace(/,.*$/, ''));
}

/**
 * Hàm thuần (test được bằng dữ liệu giả): mục đang hiệu lực cho `key` tại `ngay`, theo chuỗi thay thế
 * (sửa-đổi / thay-thế) tới mục mới nhất. Trả về { key, entry, superseded, repealed, partial }.
 */
export function resolveIn(law, amendments, key, ngay = new Date()) {
  let k = key;
  const seen = new Set();
  let partial = [];
  for (;;) {
    if (seen.has(k)) break;
    seen.add(k);
    const ams = amendmentsOf(k, ngay, amendments);
    if (ams.some((a) => a.loai === 'bai-bo' && isWhole(law[k], a))) return { key: k, entry: law[k], superseded: k !== key, repealed: true, partial };
    // Thay hẳn chỉ khi sửa đổi phủ TRỌN mục cũ (cùng điều / khoản). Mục cũ gộp nhiều khoản mà chỉ một khoản bị sửa
    // ⇒ sửa một phần: giữ mục cũ, trỏ tới khoản mới — không được đánh rơi các khoản còn hiệu lực.
    const whole = (a) => (a.loai === 'sua-doi' || a.loai === 'thay-the') && a.moi && law[a.moi] && isWhole(law[k], a);
    partial = partial.concat(ams.filter((a) => !whole(a)));
    const next = ams.find(whole);
    if (!next) break;
    k = next.moi;
  }
  return { key: k, entry: law[k], superseded: k !== key, repealed: false, partial };
}

export const resolve = (key, ngay = new Date()) => resolveIn(LAW, AMENDMENTS, key, ngay);

/**
 * Trích ngắn: "Luật 91/2025/QH15, Điều 20, khoản 1". Mục đã bị thay ⇒ trích bản đang hiệu lực;
 * bị sửa một phần ⇒ thêm ghi chú văn bản sửa đổi.
 */
export function cite(key, ngay = new Date()) {
  if (!LAW[key]) return `(chưa có trong kho: ${key})`;
  const r = resolve(key, ngay);
  const l = r.entry;
  let s = `${l.vanBan}, ${l.dieu}`;
  if (r.repealed) s += ' — đã bị bãi bỏ';
  const by = [...new Set(r.partial.map((a) => LAW[a.canCu]?.vanBan ?? a.canCu))];
  if (by.length) s += ` (đã sửa một phần bởi ${by.join(', ')})`;
  return s;
}

/** Mã mục đang hiệu lực (để code tra nguyên văn mới). */
export const current = (key, ngay = new Date()) => resolve(key, ngay).key;

export function lawStatus(today = new Date()) {
  const items = Object.values(LAW);
  const dates = items.map((l) => l.doiChieu).filter(Boolean).sort();
  const oldest = dates[0] ?? null;
  const ageDays = oldest ? Math.floor((today - new Date(oldest)) / 86_400_000) : null;
  return {
    total: items.length,
    vanBan: [...new Set(items.map((l) => l.vanBan.replace(/\s*\(sửa đổi bởi.*\)$/, '')))],
    // Chép tay từ ảnh scan chưa có lần soát thứ hai ⇒ chưa tính là đã đối chiếu.
    unverified: items.filter((l) => !l.nguyenVan || !l.nguon || !l.doiChieu || /^chep-tay/.test(l.kiemTra ?? '')).length,
    amended: new Set(AMENDMENTS.filter((a) => inForce(a, today) && a.cu).map((a) => a.cu)).size,
    oldest,
    stale: ageDays !== null && ageDays > STALE_DAYS,
  };
}

/** Tìm theo từ khoá trong tiêu đề / nguyên văn. Mục đã bị thay xếp sau mục đang hiệu lực. */
export function searchLaw(q, ngay = new Date()) {
  const s = q.toLowerCase();
  return Object.values(LAW)
    .filter((l) => `${l.tieuDe} ${l.nguyenVan}`.toLowerCase().includes(s))
    .sort((a, b) => Number(resolve(a.key, ngay).superseded) - Number(resolve(b.key, ngay).superseded));
}
