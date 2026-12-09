// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Chế độ SỰ CỐ: khi phát hiện vi phạm / lộ, mất dữ liệu cá nhân — việc phải làm, thời hạn, bản nháp thông báo.
//
// Nghĩa vụ phụ thuộc VAI TRÒ và LOẠI DỮ LIỆU (đối chiếu nguyên văn trong kho):
//   Bên kiểm soát / kiểm soát và xử lý / bên thứ ba ⇒ báo cơ quan chuyên trách ≤ 72 giờ (Luật 91 Đ23 k1), lập biên bản (k2).
//   Bên xử lý ⇒ báo KỊP THỜI cho bên kiểm soát (Luật 91 Đ23 k1, câu cuối) — luật không ghi số giờ.
//   Dữ liệu vị trí / sinh trắc ⇒ báo chủ thể ≤ 72 giờ, lưu hồ sơ ≥ 5 năm (NĐ 356 Đ29).
//   Lĩnh vực tài chính, ngân hàng, thông tin tín dụng ⇒ báo cơ quan VÀ chủ thể ≤ 72 giờ (NĐ 356 Đ8 k3).
// Điều kiện "có thể gây tổn hại…" của Đ23 k1 là phán đoán của người phụ trách — công cụ không tự quyết.
import { cite, LAW, current } from './law/index.js';
import { renderForm, orgFiller } from './forms.js';

export const VAI_TRO = ['kiem-soat', 'kiem-soat-va-xu-ly', 'xu-ly', 'ben-thu-ba'];
const TEN_VAI_TRO = { 'kiem-soat': 'Bên kiểm soát', 'kiem-soat-va-xu-ly': 'Bên kiểm soát và xử lý', 'xu-ly': 'Bên xử lý', 'ben-thu-ba': 'Bên thứ ba' };
const H72 = 72 * 3_600_000;

const fmt = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function conLai(deadline, now) {
  const ms = deadline - now;
  if (ms <= 0) return `⛔ **đã quá hạn ${Math.ceil(-ms / 3_600_000)} giờ**`;
  const h = Math.floor(ms / 3_600_000);
  return `${h <= 12 ? '⚠️ ' : ''}còn **${h} giờ ${Math.floor((ms % 3_600_000) / 60_000)} phút**`;
}

/** Tách các điểm a), b)… của nguyên văn một khoản (dùng làm danh mục nội dung bắt buộc). */
function points(key, khoan) {
  const t = LAW[current(key)]?.nguyenVan ?? ''; // bản đang hiệu lực
  const start = khoan ? t.indexOf(`${khoan}. `) : 0;
  const lines = t.slice(Math.max(0, start)).split('\n');
  const out = [];
  for (const l of lines.slice(1)) {
    if (/^\d+\. /.test(l)) break;
    if (/^[a-zđ]\) /.test(l)) out.push(l);
  }
  return out;
}

/**
 * @param {{phatHien:Date, vaiTro:string, loaiDuLieu?:string[], now?:Date}} opts
 */
export function nghiaVu({ phatHien, vaiTro, loaiDuLieu = [], now = new Date() }) {
  if (!VAI_TRO.includes(vaiTro)) throw new Error(`--vai-tro phải là một trong: ${VAI_TRO.join(', ')}`);
  const han72 = new Date(phatHien.getTime() + H72);
  const controller = vaiTro !== 'xu-ly';
  const items = [];
  if (controller) {
    items.push({ viec: 'Thông báo cơ quan chuyên trách bảo vệ dữ liệu cá nhân (Mẫu 08) — nếu vi phạm có thể gây tổn hại tới quốc phòng, an ninh, trật tự xã hội hoặc tính mạng, sức khỏe, danh dự, nhân phẩm, tài sản của chủ thể', han: han72, canCu: ['L91.thong-bao-vi-pham.72-gio', 'ND356.thong-bao-vi-pham'] });
    if (vaiTro !== 'ben-thu-ba') items.push({ viec: 'Lập biên bản xác nhận việc xảy ra vi phạm; phối hợp cơ quan chuyên trách xử lý', han: null, canCu: ['L91.thong-bao-vi-pham.k2'] });
  } else {
    items.push({ viec: 'Thông báo KỊP THỜI cho bên kiểm soát (khách hàng thuê dịch vụ) — luật không ghi số giờ; bên kiểm soát có 72 giờ kể từ khi họ phát hiện, nên báo ngay để họ kịp', han: null, canCu: ['L91.thong-bao-vi-pham.72-gio'] });
    items.push({ viec: 'Cung cấp cho bên kiểm soát đủ thông tin để họ lập Mẫu 08: thời gian, hành vi, loại và số lượng dữ liệu, hậu quả, biện pháp', han: null, canCu: ['ND356.thong-bao-vi-pham'] });
  }
  items.push({ viec: 'Ngăn chặn hành vi vi phạm, khắc phục hậu quả, phối hợp cơ quan chuyên trách', han: null, canCu: ['L91.thong-bao-vi-pham.k4'] });
  const viTriSinhTrac = loaiDuLieu.some((x) => /vi-tri|sinh-trac/.test(x));
  if (viTriSinhTrac && controller && vaiTro !== 'ben-thu-ba') {
    items.push({ viec: 'Thông báo cho CHỦ THỂ dữ liệu bị ảnh hưởng (dữ liệu vị trí / sinh trắc)', han: han72, canCu: ['ND356.thong-bao-vi-pham.vi-tri-sinh-trac'] });
    items.push({ viec: 'Không báo kịp hết chủ thể vì lý do kỹ thuật ⇒ thông báo công khai trên trang / ứng dụng chính thức, gửi từng người ngay khi được', han: null, canCu: ['ND356.thong-bao-vi-pham.vi-tri-sinh-trac'] });
    items.push({ viec: 'Lưu hồ sơ vi phạm tối thiểu 5 năm kể từ ngày khắc phục xong', han: null, canCu: ['ND356.thong-bao-vi-pham.vi-tri-sinh-trac'] });
  }
  if (loaiDuLieu.includes('tai-chinh')) {
    items.push({ viec: 'Lĩnh vực tài chính, ngân hàng, thông tin tín dụng: tổ chức trực tiếp thu thập thông báo cơ quan chuyên trách VÀ chủ thể dữ liệu (lộ, mất dữ liệu nhạy cảm)', han: han72, canCu: ['ND356.lo-mat-du-lieu.72-gio'] });
  }
  return { han72, controller, items, conLai: (d) => conLai(d, now) };
}

export function renderSuCo({ phatHien, vaiTro, loaiDuLieu = [], khaiBao = null, moTa = {}, now = new Date() }) {
  const nv = nghiaVu({ phatHien, vaiTro, loaiDuLieu, now });
  const out = [
    `# Xử lý sự cố dữ liệu cá nhân — ${TEN_VAI_TRO[vaiTro]}`,
    '',
    nv.controller
      ? `Phát hiện lúc **${fmt(phatHien)}** · Mốc 72 giờ: **${fmt(nv.han72)}** (${nv.conLai(nv.han72)}) · Bây giờ: ${fmt(now)}`
      // Bên xử lý không có đồng hồ 72 giờ riêng: đếm ngược ở đây dễ bị hiểu là hạn của mình.
      : `Phát hiện lúc **${fmt(phatHien)}** · Bây giờ: ${fmt(now)} · Bên xử lý: **báo bên kiểm soát ngay** — đồng hồ 72 giờ của họ chạy từ lúc họ biết.`,
    '',
    '> Công cụ hỗ trợ, không phải tư vấn pháp lý. Vi phạm có thuộc diện "có thể gây tổn hại…" (Luật 91 Điều 23 khoản 1) hay không do người phụ trách quyết định.',
    '',
    '## Việc phải làm',
    '',
    '| # | Việc | Hạn | Căn cứ |',
    '|---|---|---|---|',
    ...nv.items.map((it, i) => `| ${i + 1} | ${it.viec} | ${it.han ? `${fmt(it.han)} — ${nv.conLai(it.han)}` : '—'} | ${it.canCu.map(cite).join('; ')} |`),
    '',
    `Không thông báo / thông báo chậm: ${cite('ND330.thong-bao-vi-pham.vi-pham')}.`,
    '',
    '## Nội dung thông báo bắt buộc',
    '',
    `Theo ${cite('ND356.thong-bao-vi-pham')}, khoản 1:`,
    ...points('ND356.thong-bao-vi-pham', '1').map((p) => `- ${p}`),
    '',
  ];
  if (loaiDuLieu.some((x) => /vi-tri|sinh-trac/.test(x)) && nv.controller) {
    out.push(`Thông báo cho chủ thể (dữ liệu vị trí / sinh trắc) — ${cite('ND356.thong-bao-vi-pham.vi-tri-sinh-trac')}, khoản 2:`, ...points('ND356.thong-bao-vi-pham.vi-tri-sinh-trac', '2').map((p) => `- ${p}`), '');
  }
  if (nv.controller) {
    const org = orgFiller(khaiBao);
    const incident = (nhan, path) => {
      const inMoTa = path.some((s) => /Mô tả hành vi vi phạm/.test(s));
      if (inMoTa && /^Thời gian/.test(nhan)) return moTa.thoiGian ?? `Phát hiện ${fmt(phatHien)}`;
      if (inMoTa && /^Địa điểm/.test(nhan)) return moTa.diaDiem ?? null;
      if (inMoTa && /^Hành vi/.test(nhan)) return moTa.hanhVi ?? null;
      if (inMoTa && /^Các loại dữ liệu/.test(nhan)) return moTa.duLieu ?? null;
      if (inMoTa && /^Hậu quả/.test(nhan)) return moTa.hauQua ?? null;
      if (inMoTa && /^Biện pháp/.test(nhan)) return moTa.bienPhap ?? null;
      return org(nhan, path);
    };
    out.push('---', '', renderForm('08', incident));
  } else {
    out.push('Bên xử lý không gửi Mẫu 08 thay bên kiểm soát: gửi cho bên kiểm soát bản tóm tắt theo đủ các điểm trên để họ lập Mẫu 08.');
  }
  return out.join('\n');
}
