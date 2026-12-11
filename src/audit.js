// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Phong Pham
// Rà soát tổng hợp: chạy các phân tích có sẵn một lần và gom thành danh sách việc cần làm, xếp theo mức ưu tiên,
// mỗi việc kèm bằng chứng đếm được, căn cứ trong kho điều khoản và mức phạt ghi trong NĐ 330/2026/NĐ-CP.
//
// Mức phạt chép từ nguyên văn điều khoản (đối với TỔ CHỨC; cá nhân bằng một nửa — NĐ 330 Điều 7 khoản 1). Công cụ không
// kết luận "vi phạm": đây là những chỗ mà mã nguồn cho thấy chưa có biện pháp, và mức phạt nếu cơ quan có thẩm quyền xác định
// là vi phạm. Nguyên tắc cộng dồn khi nhiều hành vi cùng bị phát hiện thuộc luật xử lý vi phạm hành chính, kho chưa có.
import { basename } from 'node:path';
import { inventory, summarize } from './inventory.js';
import { flows } from './flows.js';
import { goiAi } from './goi-ai.js';
import { retention } from './retention.js';
import { hosting } from './hosting.js';
import { thuThap } from './thu-thap.js';
import { walk } from './files.js';

/** Mức phạt đã đọc trong nguyên văn: [min, max] đồng, và điều khoản. Đơn vị: triệu đồng. */
export const PHAT = {
  xbgLap: { hanhVi: 'Không lập / không nộp hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài (Mẫu 09), không cập nhật', min: 30, max: 50, canCu: 'ND330.xuyen-bien-gioi.vi-pham', khoan: 'Điều 56 khoản 1' },
  xbgHopDong: { hanhVi: 'Không có hợp đồng ràng buộc bên nhận; không bảo đảm sự đồng ý / không thông báo chủ thể về việc dữ liệu ra nước ngoài; thiếu biện pháp bảo mật', min: 50, max: 100, canCu: 'ND330.xuyen-bien-gioi.vi-pham', khoan: 'Điều 56 khoản 2' },
  dgtd: { hanhVi: 'Không lập / không nộp hồ sơ đánh giá tác động xử lý (Mẫu 10) trong 60 ngày, không cập nhật 6 tháng', min: 20, max: 30, canCu: 'ND330.dgtd-xu-ly.vi-pham', khoan: 'Điều 55 khoản 1' },
  luuTru: { hanhVi: 'Lưu trữ dữ liệu cá nhân vượt quá thời gian cần thiết', min: 20, max: 40, canCu: 'ND330.nguyen-tac-xu-ly.vi-pham', khoan: 'Điều 39 khoản 1 điểm c' },
  xoa: { hanhVi: 'Không thực hiện xóa, hủy dữ liệu cá nhân khi pháp luật yêu cầu', min: 30, max: 50, canCu: 'ND330.dieu-51', khoan: 'Điều 51 khoản 2 điểm a' },
  yeuCauPhanHoi: { hanhVi: 'Không phản hồi yêu cầu của chủ thể trong 02 ngày làm việc', min: 10, max: 20, canCu: 'ND330.dieu-44', khoan: 'Điều 44 khoản 1 điểm d' },
  yeuCauXoa: { hanhVi: 'Không thực hiện yêu cầu xóa của chủ thể trong 20 ngày', min: 30, max: 40, canCu: 'ND330.dieu-44', khoan: 'Điều 44 khoản 3 điểm c' },
  dongY: { hanhVi: 'Xử lý khi chưa có đồng ý; không ghi nhận, không lưu nhật ký về sự đồng ý', min: 30, max: 50, canCu: 'ND330.dong-y.vi-pham', khoan: 'Điều 43 khoản 1 điểm a, g' },
};

/** Trần chung (Luật 91 Điều 8; NĐ 330 Điều 7 khoản 4). */
export const TRAN = {
  khac: { moTa: 'Hành vi khác về dữ liệu cá nhân: tối đa 3 tỷ đồng', canCu: 'L91.xu-phat.khac-3-ty' },
  xuyenBienGioi: { moTa: 'Chuyển dữ liệu xuyên biên giới: tối đa 5% doanh thu năm trước liền kề', canCu: 'L91.xu-phat.xuyen-bien-gioi-5pct' },
};

const UU_TIEN = { cao: 0, 'trung-binh': 1, thap: 2 };

/**
 * @param {string} root thư mục mã nguồn (backend)
 * @param {{ internal?: string[], frontend?: string|null }} opts
 */
export function audit(root, { internal = [], frontend = null } = {}) {
  const inv = inventory(root);
  const sum = summarize(inv);
  const fl = flows(root, { internal });
  const host = hosting(root);
  const ai = goiAi(root, { depth: 3 });
  const ret = retention(root);
  const collect = frontend ? thuThap(frontend) : null;

  const abroad = fl.providers.filter((p) => p.xuyenBienGioi === 'co');
  const byRegion = fl.providers.filter((p) => p.xuyenBienGioi === 'tuy-vung');
  const regionsAbroad = host.vung.filter((v) => !v.trongNuoc);
  const hasPersonalData = sum.columns > 0;
  const rt = ret.tomTat;

  // Có bằng chứng ghi nhận đồng ý trong mã: bảng / lớp / tệp tên "Consent", "DongY".
  let consentFiles = 0;
  for (const f of walk(root, new Set(['.cs', '.ts', '.py', '.java', '.kt', '.js']))) if (/consent|dongy|dong_y/i.test(basename(f))) consentFiles++;
  const coDongY = consentFiles > 0 || ret.bang.some((b) => /consent|dongy/i.test(b.entity));

  const viec = [];
  const add = (v) => viec.push({ canCu: [], phat: [], viecCanLam: [], ...v });

  if (abroad.length || regionsAbroad.length) {
    const ten = [...abroad.map((p) => p.ten), ...regionsAbroad.map((v) => `${v.ten} ${v.vung}`)];
    add({
      id: 'xuyen-bien-gioi', muc: 'cao', tieuDe: 'Dữ liệu cá nhân ra nước ngoài, cần hồ sơ Mẫu 09',
      bangChung: `${abroad.length} dịch vụ ở nước ngoài${byRegion.length ? ` + ${byRegion.length} dịch vụ phụ thuộc vùng triển khai` : ''}${regionsAbroad.length ? `; hạ tầng đặt tại ${regionsAbroad.map((v) => `${v.vung}${v.quocGia ? ` (${v.quocGia})` : ''}`).join(', ')}` : ''}. Gồm: ${ten.slice(0, 8).join(', ')}${ten.length > 8 ? ` (+${ten.length - 8})` : ''}`,
      viecCanLam: [
        'Lập hồ sơ đánh giá tác động chuyển dữ liệu (Mẫu 09) và gửi bản chính trong 60 ngày kể từ ngày đầu chuyển (dpia --type transfer)',
        'Ký thỏa thuận xử lý dữ liệu với từng bên nhận; thông báo cho chủ thể rằng dữ liệu của họ ra nước ngoài và nêu bên nhận, mục đích',
        'Giảm phạm vi: bỏ dịch vụ không cần, chọn vùng gần, che dữ liệu cá nhân trước khi gửi',
        ...(byRegion.length ? ['Xác nhận vùng triển khai thực tế của các dịch vụ "tùy vùng"'] : []),
      ],
      canCu: ['L91.xuyen-bien-gioi.cac-truong-hop', 'L91.xuyen-bien-gioi.ho-so-60-ngay', 'ND356.xuyen-bien-gioi.ho-so-dgtd'],
      phat: [PHAT.xbgLap, PHAT.xbgHopDong],
      tran: TRAN.xuyenBienGioi,
    });
  }

  if (ai.diemGoi.length && !ai.coCheDuLieuCaNhan) {
    add({
      id: 'goi-ai-khong-che', muc: 'cao', tieuDe: 'Dữ liệu gửi tới AI không được che',
      bangChung: `${ai.diemGoi.length} điểm gọi AI (${[...new Set(ai.diemGoi.flatMap((d) => d.providers))].join(', ') || 'SDK'}); ${ai.dinhDanh.length} định danh dáng dữ liệu cá nhân trong vùng ${ai.vung} tệp; không thấy bước che${ai.multimodal ? '; có gửi ảnh / tệp đính kèm' : ''}`,
      viecCanLam: [
        'Thêm bước che họ tên, số điện thoại, email, CCCD trước khi gửi (thay bằng mã tạm, khôi phục lúc nhận phản hồi để công cụ vẫn chạy)',
        'Đưa nội dung thật sự gửi (theo mã nguồn ngày…) vào "dữ liệu gửi đi" của bên nhận trong khai báo, rồi xác nhận với người phụ trách',
      ],
      canCu: ['L91.xuyen-bien-gioi.cac-truong-hop'],
      phat: [PHAT.xbgHopDong],
    });
  }

  if (hasPersonalData) {
    add({
      id: 'dgtd-xu-ly', muc: 'cao', tieuDe: 'Cần hồ sơ đánh giá tác động xử lý (Mẫu 10)',
      bangChung: `${sum.tables} bảng, ${sum.columns} cột có dữ liệu cá nhân; ${Object.values(sum.nhayCam).flat().length} cột nhạy cảm`,
      viecCanLam: ['Lập Mẫu 10 (dpia --type processing) và gửi bản chính trong 60 ngày kể từ ngày đầu xử lý; cập nhật định kỳ 6 tháng', 'Chỉ định bộ phận / nhân sự bảo vệ dữ liệu cá nhân'],
      canCu: ['L91.dgtd.k1-lap-gui-60-ngay', 'ND356.dgtd-xu-ly.noi-dung-bao-cao', 'ND356.dgtd.cap-nhat'],
      phat: [PHAT.dgtd],
    });
  }

  if (hasPersonalData && !coDongY) {
    add({
      id: 'dong-y', muc: 'trung-binh', tieuDe: 'Chưa thấy bản ghi sự đồng ý của chủ thể',
      bangChung: 'Không có bảng, lớp hay tệp nào mang tên Consent / DongY trong mã nguồn',
      viecCanLam: ['Lưu bản ghi đồng ý: phiên bản thông báo, mục đích, thời điểm, nội dung chủ thể trả lời; xin đồng ý theo từng mục đích', 'Nếu đồng ý được xin ngoài hệ thống (hợp đồng, biểu mẫu giấy) thì ghi rõ nơi lưu trong Mẫu 10 mục 4'],
      canCu: ['L91.dong-y.k2-hieu-luc', 'L91.dong-y.k3-hinh-thuc', 'L91.dong-y.k4-nguyen-tac'],
      phat: [PHAT.dongY],
    });
  }

  if (rt.chiXoaMem > 0 || rt.chuaThayXoa > 0) {
    const nhay = ret.bang.filter((b) => b.nhayCam && b.tinhTrang !== 'co-don-theo-han').length;
    add({
      id: 'luu-tru-xoa', muc: rt.chiXoaMem > 0 ? 'cao' : 'trung-binh', tieuDe: 'Dữ liệu không có cơ chế xóa thật theo thời hạn',
      bangChung: `${rt.chiXoaMem} bảng chỉ xóa mềm, ${rt.chuaThayXoa} bảng không thấy thao tác xóa, ${rt.coDonTheoHan} bảng có job dọn${rt.donTatMacDinh ? ` (${rt.donTatMacDinh} tắt mặc định)` : ''}${nhay ? `; ${nhay} bảng nhạy cảm chưa có job dọn` : ''}`,
      viecCanLam: ['Chốt thời hạn lưu từng nhóm dữ liệu (kể cả luật chuyên ngành: kế toán, lao động) và ghi vào Mẫu 10 mục 5', 'Thêm job xóa thật dữ liệu đã xóa mềm quá hạn; đặt hạn cho nhật ký truy cập (IP, UserAgent)', ...(rt.donTatMacDinh ? ['Bật các job đang tắt mặc định sau khi chốt số ngày'] : [])],
      canCu: ['L91.dieu-14', 'ND330.nguyen-tac-xu-ly.vi-pham', 'ND330.dieu-51'],
      phat: [PHAT.luuTru, PHAT.xoa],
    });
  }

  if (hasPersonalData && ret.diemXoa.length === 0) {
    add({
      id: 'yeu-cau-chu-the', muc: 'trung-binh', tieuDe: 'Chưa thấy chức năng nhận yêu cầu xóa, sửa, rút đồng ý của chủ thể',
      bangChung: 'Không có điểm tiếp nhận yêu cầu xóa dữ liệu của chủ thể trong mã (quy trình thủ công qua email, phiếu cũng được, nhưng phải có và chạy được trong hạn)',
      viecCanLam: ['Lập quy trình + biểu mẫu + người phụ trách; ghi sổ mỗi yêu cầu với hạn phản hồi 2 ngày làm việc, hạn thực hiện 20 ngày (xóa) hoặc 10 / 15 ngày (xem, sửa, rút đồng ý)'],
      canCu: ['ND356.dieu-5', 'L91.dieu-14'],
      phat: [PHAT.yeuCauPhanHoi, PHAT.yeuCauXoa],
    });
  }

  if (byRegion.length && !host.vung.length) {
    add({
      id: 'vung-trien-khai', muc: 'trung-binh', tieuDe: 'Chưa xác nhận được vùng triển khai của các dịch vụ đám mây',
      bangChung: `${byRegion.length} dịch vụ phụ thuộc vùng (${byRegion.slice(0, 5).map((p) => p.ten).join(', ')}) và không thấy khai vùng trong cấu hình của repo`,
      viecCanLam: ['Hỏi vận hành vùng thực tế của từng dịch vụ và ghi vào bảng bên nhận (Mẫu 09 / Mẫu 10)'],
      canCu: ['L91.xuyen-bien-gioi.cac-truong-hop'],
    });
  }

  if (host.dungEmail.length && !host.smtp.length) {
    add({
      id: 'email', muc: 'thap', tieuDe: 'Mã có gửi email nhưng không thấy máy chủ SMTP trong cấu hình',
      bangChung: `${host.dungEmail.length} nơi gọi gửi thư; máy chủ không khai trong repo (khai theo môi trường hoặc theo từng tenant)`,
      viecCanLam: ['Hỏi vận hành máy chủ SMTP đang dùng; nếu đặt ngoài Việt Nam, thêm vào danh sách bên nhận'],
      canCu: ['L91.xuyen-bien-gioi.cac-truong-hop'],
    });
  }

  viec.sort((a, b) => UU_TIEN[a.muc] - UU_TIEN[b.muc]);
  return {
    root,
    tomTat: {
      bang: sum.tables, cot: sum.columns, cotNhayCam: Object.values(sum.nhayCam).flat().length,
      dichVuNuocNgoai: abroad.length, dichVuTuyVung: byRegion.length, vungHaTang: host.vung.map((v) => v.vung),
      diemGoiAi: ai.diemGoi.length, coCheDuLieuCaNhan: ai.coCheDuLieuCaNhan,
      luuTru: ret.tomTat,
      ...(collect ? { manHinhThuThap: new Set(collect.map((r) => r.screen)).size, diemThuThap: collect.length } : {}),
    },
    viec,
    hoSo: [
      ...(abroad.length || regionsAbroad.length ? [{ mau: 'Mẫu 09', ten: 'Hồ sơ đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới', hanNgay: 60, lenh: 'dpia --type transfer --cover-letter --out hs-09.docx' }] : []),
      ...(hasPersonalData ? [{ mau: 'Mẫu 10', ten: 'Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân', hanNgay: 60, lenh: 'dpia --type processing --cover-letter --out hs-10.docx' }] : []),
    ],
    khongThay: [
      'Cấu hình thật của môi trường chạy (biến môi trường, vùng đã chọn, máy chủ SMTP) và cấu hình nhập trong cơ sở dữ liệu theo từng tenant',
      'Job dọn dữ liệu ngoài repo (SQL Agent, script vận hành), chính sách sao lưu',
      'Nội dung thực tế gửi tới dịch vụ ngoài lúc chạy; sự đồng ý xin ngoài hệ thống (hợp đồng, biểu mẫu giấy)',
      'Nghĩa vụ ngoài dữ liệu cá nhân: nhật ký hệ thống lưu tối thiểu theo luật an ninh mạng, lưu trữ dữ liệu trong nước, luật chuyên ngành',
    ],
  };
}

/** Khoảng phạt ghi dạng "30–50 triệu". */
export const fmtPhat = (p) => `${p.min}–${p.max} triệu`;
