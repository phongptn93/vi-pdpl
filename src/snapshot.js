// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Ảnh chụp (snapshot) dữ liệu cá nhân + luồng ra ngoài của một hệ thống, và so sánh hai ảnh chụp.
//
// Mục đích: hồ sơ đánh giá tác động phải cập nhật khi phát sinh / thay đổi bên xử lý, bên thứ ba
// (NĐ 356 Điều 20 khoản 1). Lưu baseline trong repo, chạy `diff` ở mỗi PR để không bỏ sót thay đổi.
import { inventory, moduleOf } from './inventory.js';
import { flows } from './flows.js';
import { thuThap } from './thu-thap.js';

export const SNAPSHOT_VERSION = 1;

/** Ảnh chụp ổn định: sắp xếp cố định, không có số dòng (tránh đổi baseline khi chỉ sửa code xung quanh). */
export function buildSnapshot(root, { internal = [], giaoDien = null } = {}) {
  const inv = inventory(root)
    .map(({ module, table, column, loai, muc, diem, audit, tinCay }) => ({ module, table, column, loai, muc, ...(diem ? { diem } : {}), ...(audit ? { audit } : {}), ...(tinCay && tinCay !== 'cao' ? { tinCay } : {}) }))
    .sort((a, b) => `${a.module}.${a.table}.${a.column}`.localeCompare(`${b.module}.${b.table}.${b.column}`));
  const { providers } = flows(root, { internal });
  const prov = providers
    .map((p) => ({ id: p.id, ten: p.ten, nhom: p.nhom, quocGia: p.quocGia, xuyenBienGioi: p.xuyenBienGioi, modules: [...new Set(p.refs.map((r) => moduleOf(r.file)))].sort() }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const snap = { version: SNAPSHOT_VERSION, tool: 'vi-pdpl', inventory: inv, providers: prov };
  if (giaoDien) {
    snap.thuThap = thuThap(giaoDien)
      .map(({ screen, field, loai, muc, diem, via }) => ({ screen, field, loai, muc, via, ...(diem ? { diem } : {}) }))
      .sort((a, b) => `${a.screen}.${a.field}`.localeCompare(`${b.screen}.${b.field}`));
  }
  return snap;
}

/** Điểm thu thập mới đáng khai: dữ liệu nhạy cảm, camera / định vị / sinh trắc. */
function collectionItems(base, cur) {
  if (!cur.thuThap || !base.thuThap) return [];
  const key = (r) => `${r.screen}|${r.field}`;
  const had = new Set(base.thuThap.map(key));
  const added = cur.thuThap.filter((r) => !had.has(key(r)));
  const notable = added.filter((r) => r.muc === 'nhay-cam' || (r.via === 'thiet-bi' && !/Tải tệp/.test(r.loai)));
  const items = notable.map((r) => ({ muc: 'can-xem', noiDung: `Giao diện thu thập mới: ${r.loai} ở màn ${r.screen}`, canCu: r.muc === 'nhay-cam' ? ['ND356.nhay-cam.danh-muc', 'ND356.dgtd.cap-nhat'] : ['ND356.dgtd.cap-nhat'] }));
  const rest = added.length - notable.length;
  if (rest) items.push({ muc: 'ghi-nhan', noiDung: `${rest} ô nhập / tải tệp mới có dữ liệu cá nhân cơ bản trên giao diện`, canCu: [] });
  return items;
}

const colKey = (r) => `${r.module}.${r.table}.${r.column}`;

const normTable = (t) => t.toLowerCase().replace(/[_\s]/g, '').replace(/(ies)$/, 'y').replace(/(es|s)$/, '');

function levenshtein(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

/**
 * Bảng đổi tên (ActivityLog → ActivityLogs): cùng module, tên gần giống, cột dữ liệu cá nhân trùng ≥ 50%.
 * @returns {Map<string,string>} khoá "module.bảngMới" → "module.bảngCũ"
 */
export function detectRenames(removedTables, addedTables, colsOf) {
  const renames = new Map();
  const used = new Set();
  for (const added of addedTables) {
    const [mA, tA] = added.split(/\.(?=[^.]+$)/);
    let best = null;
    for (const removed of removedTables) {
      if (used.has(removed)) continue;
      const [mR, tR] = removed.split(/\.(?=[^.]+$)/);
      if (mA !== mR) continue;
      const a = normTable(tA);
      const r = normTable(tR);
      if (a !== r && levenshtein(a, r) > 2) continue;
      const cA = colsOf(added);
      const cR = colsOf(removed);
      const inter = [...cA].filter((c) => cR.has(c)).length;
      const jaccard = inter / new Set([...cA, ...cR]).size;
      if (jaccard >= 0.5 && (!best || jaccard > best.j)) best = { removed, j: jaccard };
    }
    if (best) { renames.set(added, best.removed); used.add(best.removed); }
  }
  return renames;
}

/**
 * So sánh hai ảnh chụp. `canCapNhat` = thay đổi phải đưa vào lần cập nhật hồ sơ.
 * Không tự kết luận thời hạn 10 ngày: các trường hợp 10 ngày (NĐ 356 Điều 20 khoản 2) là thay đổi
 * tổ chức / ngành nghề, không nhìn thấy được từ mã nguồn.
 */
export function diffSnapshots(base, cur) {
  const bCols = new Map(base.inventory.filter((r) => !r.audit).map((r) => [colKey(r), r]));
  const cCols = new Map(cur.inventory.filter((r) => !r.audit).map((r) => [colKey(r), r]));
  const bProv = new Map(base.providers.map((p) => [p.id, p]));
  const cProv = new Map(cur.providers.map((p) => [p.id, p]));
  const bTables = new Set([...bCols.values()].map((r) => `${r.module}.${r.table}`));

  const providersAdded = [...cProv.values()].filter((p) => !bProv.has(p.id));
  const providersRemoved = [...bProv.values()].filter((p) => !cProv.has(p.id));
  const providersNewModules = [...cProv.values()]
    .filter((p) => bProv.has(p.id))
    .map((p) => ({ ...p, newModules: p.modules.filter((m) => !bProv.get(p.id).modules.includes(m)) }))
    .filter((p) => p.newModules.length);
  const cTables = new Set([...cCols.values()].map((r) => `${r.module}.${r.table}`));
  const colsOf = (cols) => (t) => new Set([...cols.values()].filter((r) => `${r.module}.${r.table}` === t).map((r) => r.column));
  const rawAdded = [...cTables].filter((t) => !bTables.has(t));
  const rawRemoved = [...bTables].filter((t) => !cTables.has(t));
  const renames = detectRenames(rawRemoved, rawAdded, (t) => (cTables.has(t) ? colsOf(cCols)(t) : colsOf(bCols)(t)));
  const renamedFrom = new Set(renames.values());
  // Cột của bảng đổi tên coi như đã có nếu cùng tên cột ở bảng cũ.
  const existedBefore = (r) => {
    const t = `${r.module}.${r.table}`;
    return bCols.has(colKey(r)) || (renames.has(t) && bCols.has(`${renames.get(t)}.${r.column}`));
  };
  const columnsAdded = [...cCols.values()].filter((r) => !existedBefore(r));
  const columnsRemoved = [...bCols.values()].filter((r) => !cCols.has(colKey(r)) && !renamedFrom.has(`${r.module}.${r.table}`));
  const sensitiveAdded = columnsAdded.filter((r) => r.muc === 'nhay-cam');
  const bSensitiveTypes = new Set([...bCols.values()].filter((r) => r.muc === 'nhay-cam').map((r) => r.diem));
  const newSensitiveTypes = [...new Set(sensitiveAdded.map((r) => r.diem))].filter((d) => !bSensitiveTypes.has(d));
  const tablesAdded = rawAdded.filter((t) => !renames.has(t));

  const items = [];
  for (const p of providersAdded.filter((x) => x.xuyenBienGioi !== 'thap')) {
    items.push({
      muc: p.xuyenBienGioi === 'khong' ? 'ghi-nhan' : 'can-cap-nhat',
      noiDung: `Thêm bên xử lý / bên thứ ba: ${p.ten} (${p.quocGia}) — dùng ở ${p.modules.join(', ')}`,
      canCu: p.xuyenBienGioi === 'khong'
        ? ['ND356.dgtd.cap-nhat']
        : ['ND356.dgtd.cap-nhat', 'L91.xuyen-bien-gioi.cac-truong-hop', 'ND356.xuyen-bien-gioi.ho-so-dgtd'],
    });
  }
  for (const p of providersNewModules.filter((x) => x.xuyenBienGioi === 'co' || x.xuyenBienGioi === 'tuy-vung')) {
    items.push({ muc: 'can-xem', noiDung: `${p.ten} được dùng thêm ở ${p.newModules.join(', ')} — có thể là mục đích chuyển dữ liệu mới`, canCu: ['ND356.dgtd.cap-nhat'] });
  }
  for (const d of newSensitiveTypes) {
    const cols = sensitiveAdded.filter((r) => r.diem === d);
    items.push({ muc: 'can-cap-nhat', noiDung: `Loại dữ liệu nhạy cảm mới (điểm ${d}: ${cols[0].loai}): ${cols.map(colKey).join(', ')}`, canCu: ['ND356.nhay-cam.danh-muc', 'ND356.dgtd-xu-ly.noi-dung-bao-cao'] });
  }
  const otherSensitive = sensitiveAdded.filter((r) => !newSensitiveTypes.includes(r.diem));
  if (otherSensitive.length) items.push({ muc: 'can-xem', noiDung: `Thêm cột nhạy cảm cùng loại đã khai: ${otherSensitive.map(colKey).join(', ')}`, canCu: ['ND356.nhay-cam.danh-muc'] });
  if (tablesAdded.length) items.push({ muc: 'ghi-nhan', noiDung: `Bảng mới chứa dữ liệu cá nhân: ${tablesAdded.join(', ')}`, canCu: ['ND356.dgtd-xu-ly.noi-dung-bao-cao'] });
  if (renames.size) items.push({ muc: 'ghi-nhan', noiDung: `Đổi tên bảng (không phải dữ liệu mới): ${[...renames].map(([n, o]) => `${o.replace(/\.[^.]+$/, '').split('.').pop()}: ${o.split('.').pop()} → ${n.split('.').pop()}`).join(', ')}`, canCu: [] });
  for (const p of providersRemoved) items.push({ muc: 'ghi-nhan', noiDung: `Không còn thấy ${p.ten} trong mã — cập nhật hồ sơ nếu đã ngừng chuyển dữ liệu`, canCu: ['ND356.dgtd.cap-nhat'] });

  items.push(...collectionItems(base, cur));
  return { items, providersAdded, providersRemoved, columnsAdded, columnsRemoved, sensitiveAdded, renames: Object.fromEntries(renames) };
}
