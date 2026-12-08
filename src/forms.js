// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// In biểu mẫu dạng phẳng (thông báo, đơn): Mẫu 01a/01b/02a/02b/03a/03b/08 Phụ lục NĐ 356.
// Điền theo NHÃN: `fill(nhan, path)` trả về giá trị hoặc null (⇒ [CẦN BỔ SUNG]).
import { loadMau } from './mau.js';

const TODO = '**[CẦN BỔ SUNG]**';

function renderTruong(f, fill, path, depth) {
  const indent = '  '.repeat(depth);
  const nhan = (f.nhan ?? '').trim();
  const p = [...path, nhan];
  const hint = f.huongDan ? ` *${f.huongDan}*` : '';
  if (f.dong) {
    const cells = f.dong.map((row) => row.map((c) => `${c} ${fill(c, p) ?? TODO}`).join(' · '));
    return cells.map((l) => `${indent}- ${l}`).join('\n');
  }
  if (f.kieu === 'ky') return `${indent}- ${nhan} …`;
  const sub = (f.con ?? []).map((c) => renderTruong(c, fill, p, depth + 1)).join('\n');
  if (f.kieu === 'nhom' || (f.con?.length && !fill(nhan, p))) return [`${indent}- ${f.so ? `${f.so} ` : ''}${nhan}${hint}`, sub].filter(Boolean).join('\n');
  if (f.kieu === 'doan') {
    const v = fill(nhan, p);
    return `${indent}- ${nhan}${hint}${v ? `\n${indent}  ${v.replace(/\n/g, `\n${indent}  `)}` : ''}`;
  }
  const v = fill(nhan, p);
  return [`${indent}- ${f.so ? `${f.so} ` : ''}${nhan} ${v ?? TODO}${hint}`, sub].filter(Boolean).join('\n');
}

/**
 * @param {string} so  vd '08', '02a'
 * @param {(nhan:string, path:string[])=>string|null} fill
 */
export function renderForm(so, fill, { ngay = new Date().toISOString().slice(0, 10) } = {}) {
  const form = loadMau(so);
  const out = [`# BẢN NHÁP — ${form.mau}: ${form.tieuDe}`, '',
    `> Sinh bởi vi-pdpl ngày ${ngay} theo ${form.mau} Phụ lục Nghị định 356/2025/NĐ-CP (${form.nguon}). Nhãn nguyên văn mẫu. Công cụ hỗ trợ, không phải tư vấn pháp lý.`, ''];
  for (const p of form.phan ?? []) {
    if (p.tieuDe) out.push(`## ${p.tieuDe}`, '');
    for (const m of p.muc ?? []) {
      if (m.tieuDe || m.so) out.push(`### ${[m.so, m.tieuDe].filter(Boolean).join(' ')}`, '');
      for (const t of m.truong ?? []) out.push(renderTruong(t, fill, [m.tieuDe ?? ''], 0));
      out.push('');
    }
    for (const t of p.truong ?? []) out.push(renderTruong(t, fill, [p.tieuDe ?? ''], 0));
  }
  const text = out.join('\n');
  return `${text}\n---\nCòn **${text.split('[CẦN BỔ SUNG]').length - 1}** ô [CẦN BỔ SUNG].`;
}

/** Bộ điền dùng chung: thông tin tổ chức + người phụ trách từ khai-bao.json. */
export function orgFiller(kb) {
  const o = kb?.toChuc ?? {};
  const n = kb?.nhanSuBaoVe ?? {};
  const v = (x) => (x && String(x).trim() ? String(x) : null);
  return (nhan, path) => {
    const inDpo = path.some((s) => /Nhân sự chịu trách nhiệm|bảo vệ dữ liệu cá nhân nội bộ/i.test(s));
    if (inDpo) {
      if (/^Họ và tên/.test(nhan)) return v(n.nguoiPhuTrach);
      if (/^Chức (danh|vụ)/.test(nhan)) return v(n.chucVu);
      if (/^(Số điện thoại|Điện thoại)/.test(nhan)) return v(n.dienThoai);
      if (/^Email/.test(nhan)) return v(n.email);
    }
    if (/^Tên tổ chức/.test(nhan)) return v(o.ten);
    if (/^Địa chỉ trụ sở chính|^Địa chỉ \(trụ sở/.test(nhan)) return v(o.diaChi);
    if (/^Mã số thuế/.test(nhan)) return v(o.maSoThue);
    if (/^Điện thoại/.test(nhan)) return v(o.dienThoai);
    if (/^Website|^Webstie/.test(nhan)) return v(o.website);
    if (/^Email/.test(nhan)) return v(o.email);
    return null;
  };
}
