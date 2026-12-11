// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Khai báo của tổ chức — phần thông tin mã nguồn không cho biết (mục đích, người phụ trách, dữ liệu gửi
// cho từng bên nhận…). Lưu ở `.vi-pdpl/khai-bao.json` cạnh baseline; `ho-so` điền từ đây.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BLANK = '';

/** Khung khai báo rỗng; `benNhan` sinh theo các dịch vụ ở nước ngoài / tuỳ vùng trong snapshot. */
export function skeleton(snap) {
  const benNhan = {};
  for (const p of snap.providers.filter((x) => x.xuyenBienGioi === 'co' || x.xuyenBienGioi === 'tuy-vung')) {
    benNhan[p.id] = {
      ten: p.ten,
      duLieuGuiDi: BLANK,
      mucDich: BLANK,
      vungXuLy: p.xuyenBienGioi === 'tuy-vung' ? BLANK : p.quocGia,
      dungDeHuanLuyen: BLANK,
      thoiGianLuuTaiBenNhan: BLANK,
      hopDong: BLANK,
      maSoThue: BLANK, // bỏ trống ⇒ dùng MST pháp nhân đã đăng ký tại Việt Nam (src/providers.js PHAP_NHAN_VN) nếu có
      dangDung: true,
    };
  }
  return {
    $ghiChu: 'Điền các ô trống. Ô để trống ⇒ hồ sơ in [CẦN BỔ SUNG]. Không ghi bí mật, mật khẩu vào tệp này.',
    toChuc: { ten: BLANK, tenVietTat: BLANK, maSoThue: BLANK, diaChi: BLANK, dienThoai: BLANK, email: BLANK, website: BLANK, linhVuc: BLANK },
    nhanSuBaoVe: { boPhan: BLANK, nguoiPhuTrach: BLANK, chucVu: BLANK, dienThoai: BLANK, email: BLANK, quyetDinh: BLANK },
    vaiTro: [],
    chuThe: [{ doiTuong: BLANK, soLuong: BLANK }],
    mucDich: [{ nhomDuLieu: BLANK, mucDich: BLANK, coSoXuLy: BLANK }],
    dongY: BLANK,
    luuTru: BLANK,
    xoaHuy: BLANK,
    $ghiChuCoKhong: 'chuyenGiao / chuyenGiaoThuPhi / sanDuLieu / kinhDoanhDichVu: true = Có, false = Không, để null nếu chưa chốt',
    chuyenGiao: null,
    chuyenGiaoThuPhi: null,
    sanDuLieu: null,
    kinhDoanhDichVu: null,
    $ghiChuDichVu: 'dichVuXuLy: chép đầu câu của lựa chọn trong Mẫu 10 mục II.9, vd "Dịch vụ cung cấp và vận hành hệ thống, phần mềm tự động"',
    dichVuXuLy: [],
    bienPhap: BLANK,
    tuDanhGia: BLANK,
    ruiRo: BLANK,
    benNhan,
  };
}

/** Gộp khung mới vào khai báo cũ: chỉ thêm khoá thiếu, không ghi đè giá trị người đã điền. */
export function mergeSkeleton(existing, fresh) {
  if (existing === undefined || existing === null) return fresh;
  if (Array.isArray(fresh) || typeof fresh !== 'object') return existing;
  const out = { ...existing };
  for (const [k, v] of Object.entries(fresh)) out[k] = k in existing ? mergeSkeleton(existing[k], v) : v;
  return out;
}

export function loadKhaiBao(rootOrFile) {
  const f = rootOrFile && rootOrFile.endsWith('.json') ? rootOrFile : join(rootOrFile ?? '.', '.vi-pdpl', 'khai-bao.json');
  if (!existsSync(f)) return null;
  return JSON.parse(readFileSync(f, 'utf8'));
}

/** Giá trị đã điền (bỏ chuỗi rỗng, mảng rỗng, mảng toàn phần tử rỗng). */
export function filled(v) {
  if (v === undefined || v === null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.some(filled);
  if (typeof v === 'object') return Object.entries(v).some(([k, x]) => k !== 'ten' && k !== 'dangDung' && filled(x));
  return true;
}

/** Bên nhận ở nước ngoài trong snapshot mà khai báo chưa nói gửi dữ liệu gì. */
export function missingRecipients(snap, kb) {
  if (!kb) return [];
  return snap.providers
    .filter((p) => p.xuyenBienGioi === 'co' || p.xuyenBienGioi === 'tuy-vung')
    .filter((p) => !filled(kb.benNhan?.[p.id]?.duLieuGuiDi));
}
